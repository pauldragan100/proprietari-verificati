import { notFound } from "next/navigation";
import Link from "next/link";
import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { formatEur, formatPrice, type ListingMode } from "@/lib/text";
import { FavoriteButton } from "@/components/favorite-button";
import { VisitSlots } from "@/components/visit-slots";
import { ActionForm, Submit } from "@/components/form";
import { btnCls, StatusBadge, VerifiedBadge, inputCls } from "@/components/ui";
import { Gallery } from "@/components/gallery";
import { ListingCard, PLACEHOLDER_PHOTO } from "@/components/listing-card";
import { searchListings } from "@/lib/listings";
import { reportListing } from "@/app/actions/reports";
import { startConversation } from "@/app/actions/messages";

type Detail = {
  id: string;
  ownerId: string;
  title: string;
  mode: ListingMode;
  description: string;
  priceEur: number;
  rooms: number;
  areaM2: string;
  floor: string | null;
  yearBuilt: number | null;
  status: string;
  sector: string | null;
  kind: string;
  ownerFirstName: string;
  publishedAt: Date | null;
};

export default async function Page({ params }: PageProps<"/anunturi/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const user = await getCurrentUser();
  const [l] = await sql<Detail[]>`
    select l.id, l.owner_id, l.title, l.mode, l.description, l.price_eur, l.rooms, l.area_m2, l.floor, l.year_built,
           l.status, p.sector, p.kind, split_part(u.full_name, ' ', 1) as owner_first_name, l.published_at
    from listings l join properties p on p.id = l.property_id join users u on u.id = l.owner_id
    where l.id = ${id}`;
  if (!l) notFound();
  const isOwner = user?.id === l.ownerId;
  if (l.status !== "published" && !isOwner && user?.role !== "admin") notFound();
  const photos = await sql<{ id: string }[]>`select id from listing_photos where listing_id = ${id} order by position`;
  const [conv] = user && !isOwner
    ? await sql<{ id: string }[]>`select id from conversations where listing_id = ${id} and buyer_id = ${user.id}`
    : [];
  const existingConversation = conv?.id ?? null;

  const [similar, [fav]] = await Promise.all([
    searchListings({ mode: l.mode, sector: l.sector ?? undefined, excludeId: l.id, userId: user?.id }, 3),
    user ? sql<{ x: number }[]>`select 1 as x from favorites where user_id = ${user.id} and listing_id = ${id}` : Promise.resolve([]),
  ]);
  const photoUrls = photos.length ? photos.map((p) => `/api/foto/${p.id}`) : [PLACEHOLDER_PHOTO];
  const area = Number(l.areaM2);
  const where = l.sector?.startsWith("Sector") ? `București › ${l.sector}` : (l.sector ?? "București");
  const initials = l.ownerFirstName.slice(0, 1).toUpperCase();

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/anunturi" className="py-3 text-[15px] font-semibold text-ink-900 no-underline hover:text-navy-700">← Înapoi la anunțuri</Link>
        <span className="text-sm text-ink-600">{where}</span>
      </div>
      {l.status !== "published" && (
        <p className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-gold-50 px-4 py-3 text-sm text-gold-800">
          Previzualizare: anunțul nu e public. <StatusBadge status={l.status} />
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-start gap-7">
        <div className="min-w-0 flex-[999_1_600px]">
          <Gallery photos={photoUrls} badge={<VerifiedBadge solid />} />
          {photos.length === 0 && (
            <p className="mt-2 text-xs text-ink-500">Fotografie ilustrativă: proprietarul nu a încărcat încă poze.</p>
          )}

          <div className="mt-6 flex flex-wrap gap-2">
            <VerifiedBadge label="Identitate verificată" />
            <VerifiedBadge label="Extras CF verificat" />
            <VerifiedBadge label="0% comision" />
          </div>
          <h1 className="mb-1.5 mt-3.5 text-[32px] font-extrabold leading-tight tracking-[-0.01em]">{l.title}</h1>
          <p className="text-ink-600"><span className="capitalize">{l.kind}</span> {l.mode === "inchiriere" ? "de închiriat" : "de vânzare"} · {l.sector}</p>
          <div className="mt-3.5 flex flex-wrap items-baseline gap-3">
            <span className="text-4xl font-extrabold">{formatPrice(l.priceEur, l.mode)}</span>
            {area > 0 && l.mode === "vanzare" && <span className="font-semibold text-ink-600">{formatEur(Math.round(l.priceEur / area))}/m²</span>}
          </div>
          <dl className="my-6 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
            {[
              ["Suprafață utilă", `${area} m²`],
              ["Camere", String(l.rooms)],
              ...(l.floor ? [["Etaj", l.floor]] : []),
              ...(l.yearBuilt ? [["An construcție", String(l.yearBuilt)]] : []),
            ].map(([k, v]) => (
              <div key={k} className="rounded-[14px] border border-ink-200 px-4 py-3.5">
                <dt className="text-[13px] text-ink-600">{k}</dt>
                <dd className="text-lg font-bold">{v}</dd>
              </div>
            ))}
          </dl>
          <h2 className="mb-2 text-[21px] font-bold">Descriere</h2>
          <div className="whitespace-pre-line text-base leading-[1.65] text-ink-800">{l.description}</div>

          <div className="mt-7 rounded-[20px] border border-gold-200 bg-gold-50 px-6 py-[22px]">
            <h2 className="mb-3.5 text-[19px] font-bold text-gold-700">Ce am verificat la acest anunț</h2>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3.5 text-[15px] leading-snug">
              <div><b>✓ Identitatea</b><br /><span className="text-ink-600">Numele vânzătorului, confirmat</span></div>
              <div><b>✓ Proprietatea</b><br /><span className="text-ink-600">Vânzătorul apare ca proprietar în extrasul CF</span></div>
              <div><b>✓ Fără agenție</b><br /><span className="text-ink-600">Declarație că nu există contract de intermediere</span></div>
            </div>
          </div>

          {similar.length > 0 && (
            <>
              <h2 className="mb-3.5 mt-8 text-[21px] font-bold">Anunțuri asemănătoare</h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
                {similar.map((s) => <ListingCard key={s.id} l={s} />)}
              </div>
            </>
          )}
        </div>

        <aside className="flex flex-[1_1_330px] flex-col gap-4">
          <div className="flex flex-col gap-3.5 rounded-[20px] border border-ink-200 p-[22px] shadow-[0_14px_36px_rgba(14,26,51,.08)]">
            <div className="flex items-center gap-3">
              <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-navy-700 text-lg font-extrabold text-white">{initials}</span>
              <div>
                <b className="text-[17px]">{l.ownerFirstName}</b>
                <div className="text-[13px] font-bold text-gold-700">✓ Proprietar verificat</div>
              </div>
            </div>
            {isOwner ? (
              <p className="text-sm text-ink-600">Acesta e anunțul tău. Mesajele cumpărătorilor apar în <Link href="/mesaje" className="underline">Mesaje</Link>.</p>
            ) : existingConversation ? (
              <Link href={`/mesaje/${existingConversation}`} className={btnCls("primary", "min-h-[52px] text-base")}>
                Continuă conversația
              </Link>
            ) : user ? (
              <ActionForm action={startConversation} className="flex flex-col gap-3">
                <input type="hidden" name="listingId" value={l.id} />
                <VisitSlots />
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-ink-600">
                  Mesajul tău
                  <textarea name="body" rows={4} required className={inputCls} defaultValue={`Bună ziua, ${l.ownerFirstName}! Sunt interesat de locuință. Când ar fi posibilă o vizionare?`} />
                </label>
                <Submit>Trimite mesaj proprietarului</Submit>
              </ActionForm>
            ) : (
              <Link href={`/cont/inregistrare?rol=buyer`} className={btnCls("primary", "min-h-[52px] text-center text-base")}>
                Fă-ți cont ca să-i scrii proprietarului
              </Link>
            )}
            {!isOwner && <FavoriteButton listingId={l.id} initial={Boolean(fav)} variant="wide" />}
            <p className="text-center text-[13px] text-ink-600">Telefonul tău nu e afișat. Agenții nu au voie să contacteze proprietarii.</p>
          </div>
          <div className="rounded-2xl bg-gold-50 px-[18px] py-4 text-sm leading-normal text-gold-800">
            <b>Sfat:</b> nu plăti nimic în avans. Plata se face doar la notar. Cere extrasul CF actualizat înainte de antecontract.
          </div>
        {!isOwner && (
          <details className="rounded-2xl border border-ink-200 bg-white p-4 text-sm">
            <summary className="cursor-pointer font-medium">Mi s-a cerut comision / e agent</summary>
            <ActionForm action={reportListing} className="mt-3 space-y-3">
              <input type="hidden" name="listingId" value={l.id} />
              <select name="reason" className={inputCls} defaultValue="">
                <option value="" disabled>Motivul</option>
                <option value="agent">Vânzătorul e agent / intermediar</option>
                <option value="comision">Mi s-a cerut comision sau taxă</option>
                <option value="frauda">Pare înșelătorie</option>
                <option value="altul">Altceva</option>
              </select>
              <textarea name="details" rows={3} className={inputCls} placeholder="Ce s-a întâmplat (opțional)" />
              <Submit variant="ghost">Trimite raportarea</Submit>
            </ActionForm>
          </details>
        )}
        </aside>
      </div>
    </div>
  );
}
