import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { Badge, Card, Field, inputCls } from "@/components/ui";
import { ActionForm, Submit } from "@/components/form";
import { startStaged } from "@/app/actions/staged";
import { stagedExpireDays } from "@/lib/staged-rules";

export const metadata = { title: "Anunțuri pentru proprietari" };

const STATUS: Record<string, { t: string; tone: "green" | "amber" | "red" | "stone" }> = {
  draft: { t: "în lucru", tone: "stone" },
  invited: { t: "link trimis", tone: "amber" },
  claimed: { t: "preluat de proprietar", tone: "green" },
  cancelled: { t: "anulat", tone: "red" },
};

export default async function Page() {
  await requireUser(["admin"]);
  const rows = await sql<{ id: string; status: string; title: string | null; ownerName: string | null; sourceUrl: string | null; updatedAt: Date; listingId: string | null; listingStatus: string | null; awaitingOwner: boolean | null }[]>`
    select s.id, s.status, s.title, s.owner_name, s.source_url, s.updated_at, s.listing_id, l.status as listing_status, l.awaiting_owner
    from staged_listings s left join listings l on l.id = s.listing_id
    order by (s.status in ('draft', 'invited')) desc, s.updated_at desc limit 200`;
  const days = stagedExpireDays();
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Link href="/admin" className="text-sm underline">← Revizuire</Link>
        <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">Anunțuri pentru proprietari</h1>
        <p className="max-w-3xl text-sm text-ink-600">
          Pentru proprietarii care au fost de acord la telefon să le pregătim noi anunțul. Lipește linkul anunțului lor de pe alt site
          (câte unul, doar cu acordul proprietarului) sau completează manual. Poți publica imediat: anunțul apare cu eticheta
          „Adăugat de echipă, în curs de verificare”, fără insigna „Proprietar verificat”, iar mesajele vin în contul tău. Proprietarul
          primește un link, își face cont, încarcă extrasul CF și îl sunăm pentru identitate; abia atunci eticheta dispare.
        </p>
        <p className="text-xs text-ink-500">
          {days
            ? `Anunțurile nepreluate de proprietar se închid automat după ${days} de zile.`
            : "Anunțurile nepreluate nu se închid automat (STAGED_EXPIRE_DAYS nesetată). Când vrei, pune STAGED_EXPIRE_DAYS=30 în Render."}
        </p>
      </div>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Anunț nou pentru un proprietar</h2>
        <ActionForm action={startStaged}>
          <Field label="Linkul anunțului proprietarului (opțional)" hint="Îl păstrăm ca sursă. Unele site-uri (ex. imobiliare.ro) nu permit citirea automată: atunci lipește și textul mai jos.">
            <input name="url" type="url" className={inputCls} placeholder="https://www.imobiliare.ro/oferta/..." />
          </Field>
          <Field
            label="Textul anunțului (opțional, recomandat)"
            hint="Pe telefon: deschide anunțul, ține apăsat pe text → Selectează tot → Copiază, apoi lipește aici. Completăm din el titlul, prețul, camerele, suprafața, zona și descrierea; tu verifici."
          >
            <textarea name="pasted" rows={6} maxLength={20000} className={inputCls} placeholder="Lipește aici textul copiat din anunț" />
          </Field>
          <Submit>Pregătește anunțul</Submit>
        </ActionForm>
      </Card>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Pregătite ({rows.length})</h2>
        {rows.length === 0 && <p className="text-sm text-ink-600">Niciunul încă.</p>}
        {rows.map((r) => (
          <Card key={r.id} className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <Link href={`/admin/pentru-proprietar/${r.id}`} className="font-medium hover:underline">{r.title || "(fără titlu)"}</Link>
              <p className="text-sm text-ink-600">
                {r.ownerName || "proprietar necompletat"} · actualizat {new Date(r.updatedAt).toLocaleDateString("ro-RO", { timeZone: "Europe/Bucharest" })}
                {r.sourceUrl && <> · <span className="break-all">{new URL(r.sourceUrl).host}</span></>}
              </p>
            </div>
            {r.listingId && r.listingStatus !== "removed" && (
              <Badge tone={r.listingStatus === "published" ? "green" : "stone"}>
                {r.listingStatus === "published" ? (r.awaitingOwner ? "publicat, în curs de verificare" : "publicat, verificat") : r.listingStatus}
              </Badge>
            )}
            <Badge tone={STATUS[r.status]?.tone ?? "stone"}>{STATUS[r.status]?.t ?? r.status}</Badge>
          </Card>
        ))}
      </section>
    </div>
  );
}
