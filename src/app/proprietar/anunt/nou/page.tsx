import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { canPublishFor } from "@/lib/owner";
import { ActionForm, Submit } from "@/components/form";
import { Field, inputCls } from "@/components/ui";
import { OwnerSteps, PublishShell } from "@/components/owner-steps";
import { LivePreview, ModeAndPrice } from "@/components/listing-form-parts";
import { placeLabel } from "@/components/listing-card";
import { createListing } from "@/app/actions/owner";
import { DescriptionAssistant } from "@/components/description-assistant";
import { aiConfigured } from "@/lib/ai";

export const metadata = { title: "Anunț nou" };

export default async function Page({ searchParams }: PageProps<"/proprietar/anunt/nou">) {
  const user = await requireUser(["owner", "admin"]);
  const { proprietate } = await searchParams;
  if (typeof proprietate !== "string" || !/^[0-9a-f-]{36}$/.test(proprietate)) notFound();
  const [prop] = await sql<{ id: string; kind: string; sector: string; address: string }[]>`
    select id, kind, sector, address from properties where id = ${proprietate} and owner_id = ${user.id}`;
  if (!prop) notFound();
  if (!(await canPublishFor(user.id, prop.id)).ok) redirect("/proprietar");

  return (
    <PublishShell
      title="Anunțul tău"
      intro={<span className="capitalize">{prop.kind}, {prop.sector} · {prop.address}</span>}
      steps={<OwnerSteps current={4} done={[1, 2, 3]} />}
      aside={
        <div className="space-y-4">
        <LivePreview formId="listing-form" place={placeLabel(prop.sector)} />
        <div className="space-y-3 rounded-2xl bg-gold-50 px-5 py-4 text-sm leading-relaxed text-gold-800">
          <p><b>Sfat:</b> anunțurile cu preț realist și poze luminoase primesc mai multe mesaje în prima săptămână.</p>
          <p>Interzis: comision, „taxă de vizionare”, „comision zero la cumpărător”.</p>
        </div>
        </div>
      }
    >
      <ActionForm action={createListing} encType="multipart/form-data" className="space-y-5" id="listing-form">
        <input type="hidden" name="propertyId" value={prop.id} />
        <h2 className="text-[22px] font-bold">Detalii și preț</h2>
        <ModeAndPrice />
        <Field label="Titlu">
          <input name="title" required maxLength={100} className={inputCls} placeholder="Apartament 2 camere, renovat, lângă metrou Titan" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Camere"><input name="rooms" type="number" min={1} max={10} required className={inputCls} /></Field>
          <Field label="Suprafață utilă (m²)"><input name="areaM2" type="number" step="0.01" min={10} required className={inputCls} placeholder="ex. 54" /></Field>
          <Field label="Etaj"><input name="floor" className={inputCls} placeholder="3/8" /></Field>
          <Field label="An construcție"><input name="yearBuilt" type="number" min={1850} max={2030} className={inputCls} /></Field>
        </div>

        <h2 className="border-t border-ink-200 pt-6 text-[22px] font-bold">Descriere și fotografii</h2>
        <DescriptionAssistant propertyId={prop.id} enabled={aiConfigured()} />
        <Field label="Descriere" hint="Minim 80 de caractere. Scrie-o tu sau folosește asistentul AI.">
          <textarea name="description" required rows={8} className={inputCls} placeholder="Descrie locuința: compartimentare, stare, vecinătăți…" />
        </Field>
        <label className="flex cursor-pointer flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-ink-300 bg-white p-7 text-center hover:border-navy-700">
          <svg aria-hidden width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#14254A" strokeWidth={2}>
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <circle cx="12" cy="12" r="3.5" />
            <path d="M8 5l1.5-2h5L16 5" />
          </svg>
          <b>Adaugă fotografii</b>
          <span className="text-sm text-ink-600">Între 3 și 12 poze, JPG, PNG sau WebP, maxim 6 MB fiecare</span>
          <input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple required className="mt-2 block text-sm" />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-200 pt-5">
          <p className="text-sm text-ink-600">Anunțul se salvează ca ciornă; îl publici din contul tău.</p>
          <Submit>Salvează anunțul</Submit>
        </div>
      </ActionForm>
    </PublishShell>
  );
}
