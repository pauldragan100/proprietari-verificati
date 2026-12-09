import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { canPublishFor } from "@/lib/owner";
import { ActionForm, Submit } from "@/components/form";
import { Card, Field, inputCls } from "@/components/ui";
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
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">Anunț nou</h1>
        <p className="text-sm text-stone-600 capitalize">{prop.kind}, {prop.sector} · {prop.address}</p>
      </div>
      <Card>
        <ActionForm action={createListing} encType="multipart/form-data">
          <input type="hidden" name="propertyId" value={prop.id} />
          <Field label="Titlu">
            <input name="title" required maxLength={100} className={inputCls} placeholder="Apartament 2 camere, renovat, lângă metrou Titan" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Preț (EUR)"><input name="priceEur" type="number" min={5000} required className={inputCls} /></Field>
            <Field label="Camere"><input name="rooms" type="number" min={1} max={10} required className={inputCls} /></Field>
            <Field label="Suprafață utilă (m²)"><input name="areaM2" type="number" step="0.01" min={10} required className={inputCls} /></Field>
            <Field label="Etaj"><input name="floor" className={inputCls} placeholder="3/8" /></Field>
            <Field label="An construcție"><input name="yearBuilt" type="number" min={1850} max={2030} className={inputCls} /></Field>
          </div>
          <DescriptionAssistant propertyId={prop.id} enabled={aiConfigured()} />
          <Field label="Descriere" hint="Minim 80 de caractere. Scrie-o tu sau folosește asistentul de mai sus.">
            <textarea name="description" required rows={8} className={inputCls} />
          </Field>
          <Field label="Fotografii (3–12, JPG/PNG/WebP, max 6 MB fiecare)">
            <input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple required className="block text-sm" />
          </Field>
          <p className="text-xs text-stone-500">
            Interzis: comision, „taxă de vizionare”, „comision zero la cumpărător”. Anunțul se salvează ca ciornă; îl
            publici din contul tău.
          </p>
          <Submit>Salvează anunțul</Submit>
        </ActionForm>
      </Card>
    </div>
  );
}
