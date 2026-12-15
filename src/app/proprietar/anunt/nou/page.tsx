import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { canPublishFor } from "@/lib/owner";
import { ActionForm, Submit } from "@/components/form";
import { Field, inputCls } from "@/components/ui";
import { OwnerSteps, PublishShell } from "@/components/owner-steps";
import { LivePreview, ModeAndPrice } from "@/components/listing-form-parts";
import { getLocale, titleMeta } from "@/lib/locale";
import { makeL } from "@/lib/i18n";
import { placeText } from "@/lib/ro-geo";
import { createListing } from "@/app/actions/owner";
import { PhotoInput } from "@/components/photo-input";
import { DescriptionAssistant } from "@/components/description-assistant";
import { aiConfigured } from "@/lib/ai";

export function generateMetadata() {
  return titleMeta("Anunț nou", "New listing");
}

export default async function Page({ searchParams }: PageProps<"/proprietar/anunt/nou">) {
  const user = await requireUser(["owner", "admin"]);
  const { proprietate } = await searchParams;
  if (typeof proprietate !== "string" || !/^[0-9a-f-]{36}$/.test(proprietate)) notFound();
  const [prop] = await sql<{ id: string; kind: string; county: string; locality: string | null; sector: string | null; address: string }[]>`
    select id, kind, county, locality, sector, address from properties where id = ${proprietate} and owner_id = ${user.id}`;
  if (!prop) notFound();
  if (!(await canPublishFor(user.id, prop.id)).ok) redirect("/proprietar");
  const locale = await getLocale();
  const L = makeL(locale);
  const place = placeText(prop, locale);

  return (
    <PublishShell
      title={L("Anunțul tău", "Your listing")}
      intro={<span>{prop.kind === "casa" ? L("Casă", "House") : L("Apartament", "Flat")}, {place} · {prop.address}</span>}
      steps={<OwnerSteps current={4} done={[1, 2, 3]} />}
      aside={
        <div className="space-y-4">
        <LivePreview formId="listing-form" place={place} />
        <div className="space-y-3 rounded-2xl bg-gold-50 px-5 py-4 text-sm leading-relaxed text-gold-800">
          <p><b>{L("Sfat:", "Tip:")}</b> {L("anunțurile cu preț realist și poze luminoase primesc mai multe mesaje în prima săptămână.", "listings with a realistic price and bright photos get more messages in the first week.")}</p>
          <p>{L("Interzis: comision, „taxă de vizionare”, „comision zero la cumpărător”.", "Not allowed: commission, “viewing fee”, “zero commission for the buyer”.")}</p>
        </div>
        </div>
      }
    >
      <ActionForm action={createListing} encType="multipart/form-data" className="space-y-5" id="listing-form">
        <input type="hidden" name="propertyId" value={prop.id} />
        <h2 className="text-[22px] font-bold">{L("Detalii și preț", "Details and price")}</h2>
        <ModeAndPrice />
        <Field label={L("Titlu", "Title")}>
          <input name="title" required maxLength={100} className={inputCls} placeholder={L("Apartament 2 camere, renovat, aproape de centru", "2-room flat, renovated, close to the centre")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={L("Camere", "Rooms")}><input name="rooms" type="number" min={1} max={10} required className={inputCls} /></Field>
          <Field label={L("Suprafață utilă (m²)", "Floor area (m²)")}><input name="areaM2" type="number" step="0.01" min={10} required className={inputCls} placeholder={L("ex. 54", "e.g. 54")} /></Field>
          <Field label={L("Etaj", "Floor")}><input name="floor" className={inputCls} placeholder="3/8" /></Field>
          <Field label={L("An construcție", "Year built")}><input name="yearBuilt" type="number" min={1850} max={2030} className={inputCls} /></Field>
        </div>

        <h2 className="border-t border-ink-200 pt-6 text-[22px] font-bold">{L("Descriere și fotografii", "Description and photos")}</h2>
        <DescriptionAssistant propertyId={prop.id} enabled={aiConfigured()} />
        <Field label={L("Descriere", "Description")} hint={L("Minim 80 de caractere. Scrie-o tu sau folosește asistentul AI.", "At least 80 characters. Write it yourself or use the AI assistant.")}>
          <textarea name="description" required rows={8} className={inputCls} placeholder={L("Descrie locuința: compartimentare, stare, vecinătăți…", "Describe the home: layout, condition, surroundings…")} />
        </Field>
        <label className="flex cursor-pointer flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-ink-300 bg-white p-7 text-center hover:border-navy-700">
          <svg aria-hidden width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#14254A" strokeWidth={2}>
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <circle cx="12" cy="12" r="3.5" />
            <path d="M8 5l1.5-2h5L16 5" />
          </svg>
          <b>{L("Adaugă fotografii", "Add photos")}</b>
          <span className="text-sm text-ink-600">{L("Între 3 și 12 poze, JPG, PNG sau WebP. Le micșorăm automat, iar coordonatele GPS se șterg.", "3 to 12 photos, JPG, PNG or WebP. We resize them automatically and remove GPS coordinates.")}</span>
          <PhotoInput required />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-200 pt-5">
          <p className="text-sm text-ink-600">{L("Anunțul se salvează ca ciornă; îl publici din contul tău. Dacă apare o eroare, ce ai completat rămâne în formular.", "The listing is saved as a draft; you publish it from your account. If an error appears, what you filled in stays in the form.")}</p>
          <Submit>{L("Salvează anunțul", "Save listing")}</Submit>
        </div>
      </ActionForm>
    </PublishShell>
  );
}
