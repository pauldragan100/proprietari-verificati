import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { Badge, Card } from "@/components/ui";
import { StatusBadge } from "@/components/badges";
import { adminUserAction } from "@/app/actions/admin";

export const metadata = { title: "Utilizator" };

const when = (d: Date | null) => (d ? new Date(d).toLocaleString("ro-RO", { timeZone: "Europe/Bucharest" }) : "–");
const inputCls = "min-w-64 rounded-xl border border-ink-300 px-3 py-2 text-sm";

/** Istoricul complet al unui cont și acțiunile de administrare (PV-24). */
export default async function Page({ params, searchParams }: PageProps<"/admin/utilizator/[id]">) {
  await requireUser(["admin"]);
  const { id } = await params;
  const { eroare, ok } = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [u] = await sql<{ id: string; fullName: string; email: string; phone: string | null; role: string; status: string; createdAt: Date; emailVerifiedAt: Date | null; deletionRequestedAt: Date | null }[]>`
    select id, full_name, email, phone, role, status, created_at, email_verified_at, deletion_requested_at from users where id = ${id}`;
  if (!u) notFound();
  const [identities, checks, listings, reports, log] = await Promise.all([
    sql<{ id: string; status: string; verifiedName: string | null; note: string | null; createdAt: Date; decidedAt: Date | null }[]>`
      select id, status, verified_name, note, created_at, decided_at from identity_checks where user_id = ${id} order by created_at desc`,
    sql<{ id: string; status: string; address: string; cfNumber: string; decisionReason: string | null; createdAt: Date; decidedAt: Date | null }[]>`
      select oc.id, oc.status, p.address, p.cf_number, oc.decision_reason, oc.created_at, oc.decided_at
      from ownership_checks oc join properties p on p.id = oc.property_id where oc.user_id = ${id} order by oc.created_at desc`,
    sql<{ id: string; title: string; status: string; reviewReason: string | null }[]>`
      select id, title, status, review_reason from listings where owner_id = ${id} order by created_at desc`,
    sql<{ id: string; reason: string; status: string; createdAt: Date; title: string }[]>`
      select r.id, r.reason, r.status, r.created_at, l.title from reports r join listings l on l.id = r.listing_id
      where l.owner_id = ${id} order by r.created_at desc`,
    sql<{ action: string; actorId: string | null; createdAt: Date; meta: unknown }[]>`
      select action, actor_id, created_at, meta from audit_log where actor_id = ${id} or target = ${id} order by created_at desc limit 100`,
  ]);
  const h2 = "text-lg font-semibold";
  return (
    <div className="space-y-6">
      <Link href="/admin" className="text-sm underline">← Revizuire</Link>
      <div>
        <h1 className="text-2xl font-extrabold">{u.fullName}</h1>
        <p className="text-sm text-ink-600">
          {u.email} {u.emailVerifiedAt ? "✓" : "(neconfirmat)"} · {u.phone ?? "fără telefon"} · {u.role} · <b>{u.status}</b> · creat {when(u.createdAt)}
          {u.deletionRequestedAt && ` · ștergere cerută ${when(u.deletionRequestedAt)}`}
        </p>
      </div>
      {eroare === "motiv" && <p role="alert" className="font-semibold text-red-700">Scrie motivul (minim 5 caractere). Ajunge la utilizator și în jurnal.</p>}
      {ok && <p role="status" className="font-semibold text-navy-700">Gata.</p>}

      <Card className="space-y-3">
        <h2 className={h2}>Acțiuni</h2>
        <form action={adminUserAction} className="flex flex-wrap gap-2">
          <input type="hidden" name="userId" value={u.id} />
          <input name="reason" required aria-label="Motiv" placeholder="motivul (îl vede utilizatorul)" className={inputCls} />
          {u.status === "suspended" ? (
            <button name="action" value="reactivate" className="rounded-xl bg-navy-700 px-4 py-2 text-sm font-bold text-white">Reactivează</button>
          ) : (
            u.role !== "admin" && <button name="action" value="suspend" className="rounded-xl bg-red-700 px-4 py-2 text-sm font-bold text-white">Suspendă contul</button>
          )}
          {identities.some((i) => i.status === "approved") && (
            <button name="action" value="revoke_identity" className="rounded-xl border border-red-300 px-4 py-2 text-sm font-bold text-red-800">Retrage identitatea confirmată</button>
          )}
        </form>
      </Card>

      <section className="space-y-2">
        <h2 className={h2}>Identitate</h2>
        {identities.length === 0 && <p className="text-sm text-ink-600">Nicio cerere.</p>}
        {identities.map((i) => (
          <Card key={i.id} className="text-sm">
            <StatusBadge status={i.status} /> {i.verifiedName} · trimisă {when(i.createdAt)} · decisă {when(i.decidedAt)}
            {i.note && <p className="text-ink-600">{i.note}</p>}
          </Card>
        ))}
      </section>

      <section className="space-y-2">
        <h2 className={h2}>Locuințe și extrase CF</h2>
        {checks.map((c) => (
          <Card key={c.id} className="space-y-2 text-sm">
            <p>
              <StatusBadge status={c.status} /> <Link href={`/admin/caz/${c.id}`} className="underline">{c.address}</Link> · CF {c.cfNumber} · {when(c.createdAt)}
              {c.decisionReason && <span className="text-ink-600"> · {c.decisionReason}</span>}
            </p>
            {c.status === "approved" && (
              <form action={adminUserAction} className="flex flex-wrap gap-2">
                <input type="hidden" name="userId" value={u.id} />
                <input type="hidden" name="checkId" value={c.id} />
                <input name="reason" required aria-label="Motiv" placeholder="ex. locuința a fost vândută" className={inputCls} />
                <button name="action" value="revoke_ownership" className="rounded-xl border border-red-300 px-4 py-2 font-bold text-red-800">Retrage verificarea</button>
              </form>
            )}
          </Card>
        ))}
      </section>

      <section className="space-y-2">
        <h2 className={h2}>Anunțuri</h2>
        {listings.map((l) => (
          <Card key={l.id} className="text-sm">
            <StatusBadge status={l.status} /> <Link href={`/anunturi/${l.id}`} className="underline">{l.title}</Link>
            {l.reviewReason && <span className="text-ink-600"> · {l.reviewReason}</span>}
          </Card>
        ))}
      </section>

      <section className="space-y-2">
        <h2 className={h2}>Raportări primite</h2>
        {reports.length === 0 && <p className="text-sm text-ink-600">Niciuna.</p>}
        {reports.map((r) => (
          <Card key={r.id} className="text-sm">
            <Badge tone="red">{r.reason}</Badge> {r.title} · {r.status} · {when(r.createdAt)}
          </Card>
        ))}
      </section>

      <section className="space-y-2">
        <h2 className={h2}>Jurnal (ultimele 100)</h2>
        <ul className="space-y-1 text-sm">
          {log.map((e, i) => (
            <li key={i}>
              {when(e.createdAt)} · <b>{e.action}</b> {e.actorId && e.actorId !== u.id ? "(de admin)" : ""} {e.meta ? <span className="text-ink-500">{JSON.stringify(e.meta)}</span> : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
