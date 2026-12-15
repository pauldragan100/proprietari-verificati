import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ActionForm, Submit } from "@/components/form";
import { Card, Field, inputCls } from "@/components/ui";
import { PhotoInput } from "@/components/photo-input";
import { updateListing } from "@/app/actions/owner";
import { getL, titleMeta } from "@/lib/locale";
import { formatPrice } from "@/lib/text";
import { MAX_PHOTOS } from "@/lib/files";

export function generateMetadata() {
  return titleMeta("Modifică anunțul", "Edit listing");
}

/** Modificarea anunțului: text, preț și poze (PV-13). */
export default async function Page({ params }: PageProps<"/proprietar/anunt/[id]/editare">) {
  const user = await requireUser(["owner", "admin"]);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [l] = await sql<{ id: string; title: string; description: string; mode: "vanzare" | "inchiriere"; priceEur: number; rooms: number; areaM2: string; floor: string | null; yearBuilt: number | null; status: string }[]>`
    select id, title, description, mode, price_eur, rooms, area_m2, floor, year_built, status
    from listings where id = ${id} and owner_id = ${user.id} and status <> 'removed'`;
  if (!l) notFound();
  const [photos, history] = await Promise.all([
    sql<{ id: string }[]>`select id from listing_photos where listing_id = ${id} order by position`,
    sql<{ priceEur: number; changedAt: Date }[]>`select price_eur, changed_at from listing_price_history where listing_id = ${id} order by changed_at`,
  ]);
  const L = await getL();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/proprietar" className="text-sm underline">← {L("Anunțurile mele", "My listings")}</Link>
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">{L("Modifică anunțul", "Edit listing")}</h1>
      {l.status === "published" && (
        <p className="rounded-xl bg-gold-50 px-4 py-3 text-sm text-gold-800">
          {L(
            "Poze noi sau o scădere de preț de peste 30% trimit anunțul din nou la verificare înainte să reapară. Istoricul prețului e vizibil cumpărătorilor.",
            "New photos or a price drop of more than 30% send the listing back for a check before it reappears. The price history is visible to buyers.",
          )}
        </p>
      )}
      <Card>
        <ActionForm action={updateListing} encType="multipart/form-data">
          <input type="hidden" name="id" value={l.id} />
          <Field label={L("Titlu", "Title")}>
            <input name="title" required maxLength={100} defaultValue={l.title} className={inputCls} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={l.mode === "inchiriere" ? L("Chirie lunară (EUR)", "Monthly rent (EUR)") : L("Preț (EUR)", "Price (EUR)")}>
              <input name="priceEur" type="number" inputMode="numeric" required defaultValue={l.priceEur} className={inputCls} />
            </Field>
            <Field label={L("Camere", "Rooms")}><input name="rooms" type="number" min={1} max={10} required defaultValue={l.rooms} className={inputCls} /></Field>
            <Field label={L("Suprafață utilă (m²)", "Floor area (m²)")}><input name="areaM2" type="number" step="0.01" min={10} required defaultValue={Number(l.areaM2)} className={inputCls} /></Field>
            <Field label={L("Etaj", "Floor")}><input name="floor" defaultValue={l.floor ?? ""} className={inputCls} /></Field>
            <Field label={L("An construcție", "Year built")}><input name="yearBuilt" type="number" min={1850} max={2030} defaultValue={l.yearBuilt ?? ""} className={inputCls} /></Field>
          </div>
          {history.length > 1 && (
            <p className="text-sm text-ink-600">
              {L("Istoric preț", "Price history")}: {history.map((h) => formatPrice(h.priceEur, l.mode)).join(" → ")}
            </p>
          )}
          <Field label={L("Descriere", "Description")}>
            <textarea name="description" required rows={8} defaultValue={l.description} className={inputCls} />
          </Field>
          <fieldset className="space-y-2">
            <legend className="text-[13px] font-bold text-ink-600">{L("Poze: alege coperta sau bifează pozele de șters", "Photos: choose the cover or tick photos to delete")}</legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {photos.map((p, i) => (
                <div key={p.id} className="space-y-1 rounded-xl border border-ink-200 p-2 text-xs">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/foto/${p.id}?m=1`} alt={L(`Poza ${i + 1}`, `Photo ${i + 1}`)} className="aspect-[4/3] w-full rounded-lg object-cover" />
                  <label className="flex items-center gap-1.5"><input type="radio" name="cover" value={p.id} defaultChecked={i === 0} /> {L("copertă", "cover")}</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" name="removePhoto" value={p.id} /> {L("șterge", "delete")}</label>
                </div>
              ))}
            </div>
          </fieldset>
          <Field label={L(`Adaugă poze (în total cel mult ${MAX_PHOTOS})`, `Add photos (${MAX_PHOTOS} in total at most)`)}>
            <PhotoInput max={MAX_PHOTOS} />
          </Field>
          <Submit>{L("Salvează modificările", "Save changes")}</Submit>
        </ActionForm>
      </Card>
    </div>
  );
}
