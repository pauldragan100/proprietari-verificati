import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { namesMatch } from "@/lib/text";
import { Badge, Card } from "@/components/ui";
import { StatusBadge } from "@/components/badges";
import { placeText } from "@/lib/ro-geo";
import { clearListingFlags, decideIdentity, decideReport } from "@/app/actions/admin";
import { reviewHeldMessage } from "@/app/actions/messages";

export const metadata = { title: "Revizuire" };

export default async function Page({ searchParams }: PageProps<"/admin">) {
  await requireUser(["admin"]);
  const { eroare } = await searchParams;
  const held = await sql<{ id: string; body: string; senderName: string; senderEmail: string; title: string; moderation: { verdict?: string; reason?: string } | null }[]>`
    select m.id, m.body, u.full_name as sender_name, u.email as sender_email, l.title, m.moderation
    from messages m join users u on u.id = m.sender_id
    join conversations c on c.id = m.conversation_id join listings l on l.id = c.listing_id
    where m.status = 'held' order by m.created_at`;
  const [checks, identities, flagged, reports] = await Promise.all([
    sql<{ id: string; status: string; aiFlags: string[]; hoursWaiting: number; fullName: string; address: string; county: string; locality: string | null; sector: string | null }[]>`
      select oc.id, oc.status, oc.ai_flags, floor(extract(epoch from now() - oc.created_at) / 3600)::int as hours_waiting, u.full_name, p.address, p.county, p.locality, p.sector
      from ownership_checks oc join users u on u.id = oc.user_id join properties p on p.id = oc.property_id
      where oc.status in ('submitted', 'manual_review') order by oc.created_at`,
    sql<{ id: string; verifiedName: string; fullName: string; email: string; createdAt: Date; hasPendingCheck: boolean }[]>`
      select ic.id, ic.verified_name, u.full_name, u.email, ic.created_at,
             exists(select 1 from ownership_checks oc where oc.user_id = u.id and oc.status in ('submitted','manual_review')) as has_pending_check
      from identity_checks ic join users u on u.id = ic.user_id
      where ic.status = 'pending' order by ic.created_at`,
    sql<{ id: string; title: string; flags: string[] }[]>`
      select id, title, flags from listings where cardinality(flags) > 0 and status <> 'removed' order by created_at`,
    sql<{ id: string; reason: string; details: string | null; listingId: string; title: string; createdAt: Date }[]>`
      select r.id, r.reason, r.details, r.listing_id, l.title, r.created_at
      from reports r left join listings l on l.id = r.listing_id where r.status = 'open' order by r.created_at`,
  ]);

  return (
    <div className="space-y-8">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">Revizuire umană</h1>
      <p className="text-sm text-ink-600">Țintă: răspuns sub 24 de ore. AI-ul nu respinge singur cazurile neclare; decizia e aici.</p>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Extrase CF de verificat ({checks.length})</h2>
        {checks.length === 0 && <p className="text-sm text-ink-600">Nimic în coadă.</p>}
        {checks.map((c) => (
          <Card key={c.id} className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <Link href={`/admin/caz/${c.id}`} className="font-medium hover:underline">{c.fullName}</Link>
              <p className="text-sm text-ink-600">{c.address} · {placeText(c, "ro")}</p>
              <div className="mt-1 flex flex-wrap gap-1">{c.aiFlags.map((f) => <Badge key={f} tone="amber">{f}</Badge>)}</div>
            </div>
            <span className={`text-sm ${c.hoursWaiting > 24 ? "font-semibold text-red-700" : "text-ink-500"}`}>
              acum {c.hoursWaiting} h
            </span>
            <StatusBadge status={c.status} />
            <Link href={`/admin/caz/${c.id}`} className="rounded-xl font-bold bg-navy-700 px-4 py-2 text-sm font-medium text-white">Deschide</Link>
          </Card>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Identități în așteptare ({identities.length})</h2>
        <p className="text-sm text-ink-600">
          Numele tastat nu dovedește nimic. Confirmă doar după ce ai văzut actul de identitate al persoanei (apel video cu actul în mână)
          și scrie cum ai verificat. Nu nota seria sau CNP-ul.
        </p>
        {eroare === "dovada" && <p className="text-sm font-semibold text-red-700">Scrie cum ai verificat actul (minim 10 caractere) înainte să confirmi.</p>}
        {identities.map((i) => (
          <Card key={i.id} className="flex flex-wrap items-center gap-3">
            <div className="flex-1">
              <p className="font-medium">{i.verifiedName}</p>
              <p className="text-sm text-ink-600">Cont: {i.fullName} · {i.email}{i.hasPendingCheck && " · are și un extras CF în coadă (decide acolo)"}</p>
              {!namesMatch(i.verifiedName, i.fullName) && <Badge tone="amber">numele declarat diferă de numele contului</Badge>}
            </div>
            <form action={decideIdentity} className="flex flex-wrap gap-2">
              <input type="hidden" name="id" value={i.id} />
              <input name="note" aria-label="Cum ai verificat actul" placeholder="ex. apel video 15 dec, act văzut, nume identic" className="min-w-64 rounded-xl border border-ink-300 px-3 py-2 text-sm" />
              <button name="decision" value="approved" className="rounded-xl font-bold bg-navy-700 px-4 py-2 text-sm text-white">Confirmă</button>
              <button name="decision" value="declined" className="rounded-xl font-bold border border-ink-300 px-4 py-2 text-sm">Respinge</button>
            </form>
          </Card>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Anunțuri semnalate automat ({flagged.length})</h2>
        {flagged.map((l) => (
          <Card key={l.id} className="flex flex-wrap items-center gap-3">
            <div className="flex-1">
              <Link href={`/anunturi/${l.id}`} className="font-medium hover:underline">{l.title}</Link>
              <div className="mt-1 flex gap-1">{l.flags.map((f) => <Badge key={f} tone="amber">{f}</Badge>)}</div>
            </div>
            <form action={clearListingFlags} className="flex gap-2">
              <input type="hidden" name="id" value={l.id} />
              <button name="action" value="clear" className="rounded-xl font-bold bg-navy-700 px-4 py-2 text-sm text-white">E în regulă</button>
              <button name="action" value="remove" className="rounded-xl font-bold border border-red-300 px-4 py-2 text-sm text-red-800">Șterge anunțul</button>
            </form>
          </Card>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Mesaje reținute de AI ({held.length})</h2>
        {held.map((m) => (
          <Card key={m.id} className="space-y-2">
            <p className="text-sm text-ink-600">
              <strong>{m.senderName}</strong> ({m.senderEmail}) despre „{m.title}”
              {m.moderation?.verdict && <> · <Badge tone="red">{m.moderation.verdict}</Badge> {m.moderation.reason}</>}
            </p>
            <p className="whitespace-pre-line rounded-xl font-bold bg-ink-50 p-2 text-sm">{m.body}</p>
            <form action={reviewHeldMessage} className="flex flex-wrap gap-2">
              <input type="hidden" name="id" value={m.id} />
              <button name="action" value="release" className="rounded-xl font-bold bg-navy-700 px-4 py-2 text-sm text-white">E în regulă, livrează</button>
              <button name="action" value="remove" className="rounded-xl font-bold border border-ink-300 px-4 py-2 text-sm">Șterge mesajul</button>
              <button name="action" value="suspend" className="rounded-xl font-bold bg-red-700 px-4 py-2 text-sm text-white">Șterge și suspendă contul</button>
            </form>
          </Card>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Raportări „agent / comision” ({reports.length})</h2>
        {reports.map((r) => (
          <Card key={r.id} className="flex flex-wrap items-center gap-3">
            <div className="flex-1">
              <p className="font-medium"><Badge tone="red">{r.reason}</Badge> <Link href={`/anunturi/${r.listingId}`} className="hover:underline">{r.title}</Link></p>
              {r.details && <p className="text-sm text-ink-600">{r.details}</p>}
            </div>
            <form action={decideReport} className="flex gap-2">
              <input type="hidden" name="id" value={r.id} />
              <button name="decision" value="confirmed" className="rounded-xl font-bold bg-red-700 px-4 py-2 text-sm text-white">Confirmă (șterge + suspendă)</button>
              <button name="decision" value="dismissed" className="rounded-xl font-bold border border-ink-300 px-4 py-2 text-sm">Respinge</button>
            </form>
          </Card>
        ))}
      </section>
    </div>
  );
}
