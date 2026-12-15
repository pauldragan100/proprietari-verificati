import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { Badge, Card, Field, inputCls, btnCls } from "@/components/ui";
import { ActionForm } from "@/components/form";
import { ExtractButton } from "@/components/extract-progress";
import { startStaged } from "@/app/actions/staged";
import { EXTRACT_STATUS, stagedExpireDays } from "@/lib/staged-rules";
import { searchStaged, stagedFiltersFrom } from "@/lib/staged";
import { pricePerM2 } from "@/lib/listing-facts";
import { formatPrice } from "@/lib/text";
import { placeText, COUNTIES } from "@/lib/ro-geo";
import { PORTALS } from "@/lib/portals";

export const metadata = { title: "Anunțuri pentru proprietari" };

const STATUS: Record<string, { t: string; tone: "green" | "amber" | "red" | "stone" }> = {
  draft: { t: "în lucru", tone: "stone" },
  invited: { t: "link trimis", tone: "amber" },
  claimed: { t: "preluat de proprietar", tone: "green" },
  cancelled: { t: "anulat", tone: "red" },
};

export default async function Page({ searchParams }: PageProps<"/admin/pentru-proprietar">) {
  await requireUser(["admin"]);
  const sp = await searchParams;
  const f = stagedFiltersFrom(sp);
  const rows = await searchStaged(f);
  const days = stagedExpireDays();
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => typeof v === "string" && v) as [string, string][]).toString();
  const portalLabel = (id: string | null) => PORTALS.find((p) => p.id === id)?.label ?? id ?? "manual";
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Link href="/admin" className="text-sm underline">← Revizuire</Link>
        <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">Anunțuri pentru proprietari</h1>
        <p className="max-w-3xl text-sm text-ink-600">
          Pentru proprietarii care au fost de acord să le publicăm noi anunțul. Introduci linkul anunțului lor → extragem datele (dacă
          site-ul permite) → verifici și corectezi → salvezi și publici. Anunțul apare cu eticheta „Adăugat de echipă, în curs de
          verificare”; nimic nu apare ca verificat până nu confirmă proprietarul.
        </p>
        <p className="text-xs text-ink-500">
          {days
            ? `Anunțurile nepreluate de proprietar se închid automat după ${days} de zile.`
            : "Anunțurile nepreluate nu se închid automat (STAGED_EXPIRE_DAYS nesetată). Când vrei, pune STAGED_EXPIRE_DAYS=30 în Render."}
        </p>
      </div>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Extrage un anunț</h2>
        <ActionForm action={startStaged}>
          <Field label="Linkul anunțului" hint={`Portaluri cunoscute: ${PORTALS.map((p) => p.label).join(", ")}; merge și altele. Citim doar această pagină, respectăm robots.txt și nu ocolim blocările.`}>
            <input name="url" type="url" className={inputCls} placeholder="https://www.imobiliare.ro/oferta/..." />
          </Field>
          <Field
            label="Textul anunțului (recomandat pentru imobiliare.ro, care blochează citirea automată)"
            hint="Pe telefon: deschide anunțul, ține apăsat pe text → Selectează tot → Copiază, apoi lipește aici."
          >
            <textarea name="pasted" rows={5} maxLength={20000} className={inputCls} placeholder="Lipește aici textul copiat din anunț" />
          </Field>
          <ExtractButton>Extrage anunțul</ExtractButton>
        </ActionForm>
      </Card>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-semibold">Istoric ({rows.length})</h2>
          <div className="flex gap-2">
            <a href={`/api/admin/pregatite/export?format=csv${qs ? `&${qs}` : ""}`} className={btnCls("ghost", "min-h-10 px-3 text-sm")}>Export CSV</a>
            <a href={`/api/admin/pregatite/export?format=xlsx${qs ? `&${qs}` : ""}`} className={btnCls("ghost", "min-h-10 px-3 text-sm")}>Export Excel</a>
          </div>
        </div>
        <form className="grid gap-2 sm:grid-cols-6">
          <input name="q" defaultValue={f.q ?? ""} placeholder="Caută: adresă, titlu, telefon, nume, agenție, link" className={`${inputCls} sm:col-span-2`} />
          <select name="judet" defaultValue={f.county ?? ""} className={inputCls} aria-label="Județ">
            <option value="">Toate județele</option>
            {COUNTIES.map((c) => <option key={c.name}>{c.name}</option>)}
          </select>
          <select name="tip" defaultValue={f.kind ?? ""} className={inputCls} aria-label="Tip">
            <option value="">Orice tip</option>
            <option value="apartament">Apartament</option>
            <option value="casa">Casă</option>
          </select>
          <input name="min" type="number" defaultValue={f.minPrice ?? ""} placeholder="Preț min €" className={inputCls} />
          <input name="max" type="number" defaultValue={f.maxPrice ?? ""} placeholder="Preț max €" className={inputCls} />
          <select name="status" defaultValue={f.status ?? ""} className={inputCls} aria-label="Status">
            <option value="">Orice status</option>
            {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.t}</option>)}
          </select>
          <button className={btnCls("primary", "min-h-12")}>Filtrează</button>
          {qs && <Link href="/admin/pentru-proprietar" className="self-center text-sm underline">Șterge filtrele</Link>}
        </form>
        {rows.length === 0 && <p className="text-sm text-ink-600">Nimic găsit.</p>}
        {rows.map((r) => {
          const ppm = pricePerM2(r.priceEur, r.areaM2);
          return (
            <Card key={r.id} className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <Link href={`/admin/pentru-proprietar/${r.id}`} className="font-medium hover:underline">{r.title || "(fără titlu)"}</Link>
                <p className="text-sm text-ink-600">
                  {[
                    r.priceEur ? `${formatPrice(r.priceEur, r.mode, "ro")}${ppm && r.mode === "vanzare" ? ` (${ppm} €/m²)` : ""}` : null,
                    r.rooms ? `${r.rooms} cam.` : null,
                    r.areaM2 ? `${Number(r.areaM2)} m²` : null,
                    r.county ? placeText(r, "ro") : null,
                    r.ownerName,
                    r.ownerPhone,
                  ].filter(Boolean).join(" · ")}
                </p>
                <p className="text-xs text-ink-500">
                  {portalLabel(r.portal)} · {new Date(r.extractedAt ?? r.createdAt).toLocaleString("ro-RO", { timeZone: "Europe/Bucharest" })} · {r.photoCount} poze
                </p>
              </div>
              <Badge tone={EXTRACT_STATUS[r.extractStatus ?? "manual"].tone}>{EXTRACT_STATUS[r.extractStatus ?? "manual"].t}</Badge>
              {r.listingId && r.listingStatus !== "removed" && (
                <Badge tone={r.listingStatus === "published" ? "green" : "stone"}>
                  {r.listingStatus === "published" ? (r.awaitingOwner ? "pe site, în curs de verificare" : "pe site, verificat") : r.listingStatus}
                </Badge>
              )}
              <Badge tone={STATUS[r.status]?.tone ?? "stone"}>{STATUS[r.status]?.t ?? r.status}</Badge>
            </Card>
          );
        })}
      </section>
    </div>
  );
}
