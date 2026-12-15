import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { namesMatch } from "@/lib/text";
import { Badge, Card } from "@/components/ui";
import { StatusBadge } from "@/components/badges";
import { placeText } from "@/lib/ro-geo";
import { clearListingFlags, closeContactRequest, decideIdentity, decideListing, decideReport } from "@/app/actions/admin";
import { formatPrice } from "@/lib/text";
import { reviewHeldMessage } from "@/app/actions/messages";

export const metadata = { title: "Revizuire" };

export default async function Page({ searchParams }: PageProps<"/admin">) {
  await requireUser(["admin"]);
  const { eroare } = await searchParams;
  const held = await sql<{ id: string; body: string; senderId: string; senderName: string; senderEmail: string; title: string; moderation: { verdict?: string; reason?: string; payment?: string[]; contact?: string[]; reported_by?: string } | null }[]>`
    select m.id, m.body, m.sender_id, u.full_name as sender_name, u.email as sender_email, l.title, m.moderation
    from messages m join users u on u.id = m.sender_id
    join conversations c on c.id = m.conversation_id join listings l on l.id = c.listing_id
    where m.status = 'held' order by m.created_at`;
  const [pending, contacts] = await Promise.all([
    sql<{ id: string; title: string; reviewReason: string | null; ownerId: string; ownerName: string; priceEur: number; mode: "vanzare" | "inchiriere"; areaM2: number; county: string; locality: string | null; sector: string | null }[]>`
      select l.id, l.title, l.review_reason, l.owner_id, u.full_name as owner_name, l.price_eur, l.mode, l.area_m2, p.county, p.locality, p.sector
      from listings l join users u on u.id = l.owner_id join properties p on p.id = l.property_id
      where l.status = 'pending_review' order by l.updated_at`,
    sql<{ id: string; name: string; email: string; kind: string; body: string; userId: string | null; createdAt: Date }[]>`
      select id, name, email, kind, body, user_id, created_at from contact_requests where status = 'open' order by created_at`,
  ]);
  const [checks, identities, flagged, reports] = await Promise.all([
    sql<{ id: string; status: string; aiFlags: string[]; hoursWaiting: number; fullName: string; address: string; county: string; locality: string | null; sector: string | null }[]>`
      select oc.id, oc.status, oc.ai_flags, floor(extract(epoch from now() - oc.created_at) / 3600)::int as hours_waiting, u.full_name, p.address, p.county, p.locality, p.sector
      from ownership_checks oc join users u on u.id = oc.user_id join properties p on p.id = oc.property_id
      where oc.status in ('submitted', 'manual_review') order by oc.created_at`,
    sql<{ id: string; userId: string; verifiedName: string; fullName: string; email: string; phone: string | null; callPref: string | null; createdAt: Date; hasPendingCheck: boolean }[]>`
      select ic.id, u.id as user_id, ic.verified_name, u.full_name, u.email, u.phone, ic.call_pref, ic.created_at,
             exists(select 1 from ownership_checks oc where oc.user_id = u.id and oc.status in ('submitted','manual_review')) as has_pending_check
      from identity_checks ic join users u on u.id = ic.user_id
      where ic.status = 'pending' order by ic.created_at`,
    sql<{ id: string; title: string; flags: string[] }[]>`
      select id, title, flags from listings where cardinality(flags) > 0 and status = 'published' order by created_at`,
    sql<{ id: string; reason: string; details: string | null; listingId: string; title: string; createdAt: Date }[]>`
      select r.id, r.reason, r.details, r.listing_id, l.title, r.created_at
      from reports r left join listings l on l.id = r.listing_id where r.status = 'open' order by r.created_at`,
  ]);

  return (
    <div className="space-y-8">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">Revizuire umană</h1>
      <p className="text-sm text-ink-600">Țintă: răspuns sub 24 de ore. AI-ul nu respinge singur cazurile neclare; decizia e aici.</p>
      <p className="text-sm">
        <Link href="/admin/pentru-proprietar" className="font-bold underline">Adaugă anunț pentru un proprietar</Link>{" "}
        <span className="text-ink-600">(proprietari care au fost de acord la telefon; poți porni de la linkul anunțului lor)</span>
      </p>
      <form action="/admin/utilizatori" className="flex max-w-md gap-2">
        <input name="q" aria-label="Caută utilizator" placeholder="Caută utilizator (nume, e-mail, telefon)" className="min-h-11 flex-1 rounded-xl border border-ink-300 px-3 text-sm" />
        <button className="rounded-xl bg-navy-700 px-4 text-sm font-bold text-white">Caută</button>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Anunțuri de aprobat ({pending.length})</h2>
        {eroare === "motiv_anunt" && <p className="text-sm font-semibold text-red-700">Scrie motivul respingerii (minim 5 caractere).</p>}
        {pending.length === 0 && <p className="text-sm text-ink-600">Nimic în coadă.</p>}
        {pending.map((l) => (
          <Card key={l.id} className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/anunturi/${l.id}`} className="font-medium hover:underline">{l.title}</Link>
              <span className="text-sm text-ink-600">
                {formatPrice(l.priceEur, l.mode, "ro")} · {Number(l.areaM2)} m² · {placeText(l, "ro")} ·{" "}
                <Link href={`/admin/utilizator/${l.ownerId}`} className="underline">{l.ownerName}</Link>
              </span>
            </div>
            {l.reviewReason && <div className="flex flex-wrap gap-1">{l.reviewReason.split("; ").map((r) => <Badge key={r} tone="amber">{r}</Badge>)}</div>}
            <p className="text-xs text-ink-600">Verifică pozele (căutare inversă de imagini), prețul și textul. La primul anunț, sună proprietarul.</p>
            <form action={decideListing} className="flex flex-wrap gap-2">
              <input type="hidden" name="id" value={l.id} />
              <input name="reason" aria-label="Motivul respingerii" placeholder="motivul, dacă respingi" className="min-w-64 rounded-xl border border-ink-300 px-3 py-2 text-sm" />
              <button name="decision" value="approved" className="rounded-xl font-bold bg-navy-700 px-4 py-2 text-sm text-white">Aprobă și publică</button>
              <button name="decision" value="rejected" className="rounded-xl font-bold border border-ink-300 px-4 py-2 text-sm">Respinge</button>
            </form>
          </Card>
        ))}
      </section>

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
          Numele tastat nu dovedește nimic. Confirmă doar după un apel video în care ai văzut actul de identitate în mâna persoanei
          (fața să corespundă) și o factură de utilități pe numele ei pentru adresa din extras. Scrie cum ai verificat. Nu nota seria sau CNP-ul și nu face capturi.
        </p>
        {eroare === "dovada" && <p className="text-sm font-semibold text-red-700">Scrie cum ai verificat actul (minim 10 caractere) înainte să confirmi.</p>}
        {identities.map((i) => (
          <Card key={i.id} className="flex flex-wrap items-center gap-3">
            <div className="flex-1">
              <p className="font-medium">{i.verifiedName}</p>
              <p className="text-sm text-ink-600">
                Cont: <Link href={`/admin/utilizator/${i.userId}`} className="underline">{i.fullName}</Link> · {i.email} · tel. {i.phone ?? "–"}
                {i.callPref && <> · sună: {i.callPref}</>}
                {i.hasPendingCheck && " · are și un extras CF în coadă (decide acolo)"}
              </p>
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
        <h2 className="text-lg font-semibold">Anunțuri publicate cu semnale ({flagged.length})</h2>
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
        <h2 className="text-lg font-semibold">Mesaje reținute ({held.length})</h2>
        {held.map((m) => (
          <Card key={m.id} className="space-y-2">
            <p className="text-sm text-ink-600">
              <Link href={`/admin/utilizator/${m.senderId}`} className="font-bold underline">{m.senderName}</Link> ({m.senderEmail}) despre „{m.title}”
              {m.moderation?.verdict && <> · <Badge tone="red">{m.moderation.verdict}</Badge> {m.moderation.reason}</>}
              {m.moderation?.payment?.length ? <> · <Badge tone="red">bani: {m.moderation.payment.join(", ")}</Badge></> : null}
              {m.moderation?.reported_by && <> · <Badge tone="amber">raportat de destinatar</Badge></>}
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
        <h2 className="text-lg font-semibold">Raportări ({reports.length})</h2>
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
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Cereri prin formularul de contact ({contacts.length})</h2>
        <p className="text-sm text-ink-600">Cererile GDPR au termen legal de 30 de zile. Contestațiile se analizează de altă persoană decât cea care a suspendat, când se poate.</p>
        {contacts.map((c) => (
          <Card key={c.id} className="space-y-2">
            <p className="text-sm">
              <Badge tone={c.kind === "frauda" ? "red" : c.kind === "gdpr" ? "amber" : "stone"}>{c.kind}</Badge>{" "}
              <strong>{c.name}</strong> · {c.email}
              {c.userId && <> · <Link href={`/admin/utilizator/${c.userId}`} className="underline">cont</Link></>} ·{" "}
              {new Date(c.createdAt).toLocaleString("ro-RO", { timeZone: "Europe/Bucharest" })}
            </p>
            <p className="whitespace-pre-line rounded-xl bg-ink-50 p-2 text-sm">{c.body}</p>
            <form action={closeContactRequest} className="flex flex-wrap gap-2">
              <input type="hidden" name="id" value={c.id} />
              <input name="note" aria-label="Ce s-a făcut" placeholder="ce ai făcut (rămâne în jurnal)" className="min-w-64 rounded-xl border border-ink-300 px-3 py-2 text-sm" />
              <button className="rounded-xl font-bold bg-navy-700 px-4 py-2 text-sm text-white">Rezolvată</button>
            </form>
          </Card>
        ))}
      </section>
    </div>
  );
}
