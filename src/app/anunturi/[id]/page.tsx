import { notFound } from "next/navigation";
import Link from "next/link";
import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { formatEur, formatPrice, type ListingMode } from "@/lib/text";
import { getLocale } from "@/lib/locale";
import { placeText } from "@/lib/ro-geo";
import { makeL } from "@/lib/i18n";
import { FavoriteButton } from "@/components/favorite-button";
import { VisitSlots } from "@/components/visit-slots";
import { ActionForm, Submit } from "@/components/form";
import { btnCls, inputCls } from "@/components/ui";
import { StatusBadge, VerifiedBadge } from "@/components/badges";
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
  county: string;
  locality: string | null;
  sector: string | null;
  kind: string;
  ownerFirstName: string;
  publishedAt: Date | null;
};

export default async function Page({ params }: PageProps<"/anunturi/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const user = await getCurrentUser();
  const locale = await getLocale();
  const L = makeL(locale);
  const [l] = await sql<Detail[]>`
    select l.id, l.owner_id, l.title, l.mode, l.description, l.price_eur, l.rooms, l.area_m2, l.floor, l.year_built,
           l.status, p.county, p.locality, p.sector, p.kind, split_part(u.full_name, ' ', 1) as owner_first_name, l.published_at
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
    searchListings({ mode: l.mode, county: l.county, excludeId: l.id, userId: user?.id }, 3),
    user ? sql<{ x: number }[]>`select 1 as x from favorites where user_id = ${user.id} and listing_id = ${id}` : Promise.resolve([]),
  ]);
  const photoUrls = photos.length ? photos.map((p) => `/api/foto/${p.id}`) : [PLACEHOLDER_PHOTO];
  const area = Number(l.areaM2);
  const where = placeText(l, locale);
  const kindLabel = l.kind === "casa" ? L("Casă", "House") : L("Apartament", "Flat");
  const initials = l.ownerFirstName.slice(0, 1).toUpperCase();

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/anunturi" className="py-3 text-[15px] font-semibold text-ink-900 no-underline hover:text-navy-700">← {L("Înapoi la anunțuri", "Back to listings")}</Link>
        <span className="text-sm text-ink-600">{where}</span>
      </div>
      {l.status !== "published" && (
        <p className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-gold-50 px-4 py-3 text-sm text-gold-800">
          {L("Previzualizare: anunțul nu e public.", "Preview: this listing is not public.")} <StatusBadge status={l.status} />
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-start gap-7">
        <div className="min-w-0 flex-[999_1_600px]">
          <Gallery photos={photoUrls} badge={<VerifiedBadge solid />} />
          {photos.length === 0 && (
            <p className="mt-2 text-xs text-ink-500">{L("Fotografie ilustrativă: proprietarul nu a încărcat încă poze.", "Illustrative photo: the owner has not uploaded photos yet.")}</p>
          )}

          <div className="mt-6 flex flex-wrap gap-2">
            <VerifiedBadge label={L("Identitate verificată", "ID verified")} />
            <VerifiedBadge label={L("Extras CF verificat", "Land register checked")} />
            <VerifiedBadge label={L("0% comision", "0% commission")} />
          </div>
          <h1 className="mb-1.5 mt-3.5 text-[32px] font-extrabold leading-tight tracking-[-0.01em]">{l.title}</h1>
          <p className="text-ink-600">{kindLabel} {l.mode === "inchiriere" ? L("de închiriat", "for rent") : L("de vânzare", "for sale")} · {where}</p>
          <div className="mt-3.5 flex flex-wrap items-baseline gap-3">
            <span className="text-4xl font-extrabold">{formatPrice(l.priceEur, l.mode, locale)}</span>
            {area > 0 && l.mode === "vanzare" && <span className="font-semibold text-ink-600">{formatEur(Math.round(l.priceEur / area), locale)}/m²</span>}
          </div>
          <dl className="my-6 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
            {[
              [L("Suprafață utilă", "Floor area"), `${area} m²`],
              [L("Camere", "Rooms"), String(l.rooms)],
              ...(l.floor ? [[L("Etaj", "Floor"), l.floor]] : []),
              ...(l.yearBuilt ? [[L("An construcție", "Year built"), String(l.yearBuilt)]] : []),
            ].map(([k, v]) => (
              <div key={k} className="rounded-[14px] border border-ink-200 px-4 py-3.5">
                <dt className="text-[13px] text-ink-600">{k}</dt>
                <dd className="text-lg font-bold">{v}</dd>
              </div>
            ))}
          </dl>
          <h2 className="mb-2 text-[21px] font-bold">{L("Descriere", "Description")}</h2>
          <div className="whitespace-pre-line text-base leading-[1.65] text-ink-800">{l.description}</div>

          <div className="mt-7 rounded-[20px] border border-gold-200 bg-gold-50 px-6 py-[22px]">
            <h2 className="mb-3.5 text-[19px] font-bold text-gold-700">{L("Ce am verificat la acest anunț", "What we checked for this listing")}</h2>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3.5 text-[15px] leading-snug">
              <div><b>✓ {L("Identitatea", "Identity")}</b><br /><span className="text-ink-600">{L("Numele vânzătorului, confirmat", "The seller’s name, confirmed")}</span></div>
              <div><b>✓ {L("Proprietatea", "Ownership")}</b><br /><span className="text-ink-600">{L("Vânzătorul apare ca proprietar în extrasul CF", "The seller is listed as owner in the land register")}</span></div>
              <div><b>✓ {L("Fără agenție", "No agency")}</b><br /><span className="text-ink-600">{L("Declarație că nu există contract de intermediere", "Signed statement that no agency contract exists")}</span></div>
            </div>
          </div>

          {similar.length > 0 && (
            <>
              <h2 className="mb-3.5 mt-8 text-[21px] font-bold">{L("Anunțuri asemănătoare", "Similar listings")}</h2>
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
                <div className="text-[13px] font-bold text-gold-700">✓ {L("Proprietar verificat", "Verified owner")}</div>
              </div>
            </div>
            {isOwner ? (
              <p className="text-sm text-ink-600">{L("Acesta e anunțul tău. Mesajele cumpărătorilor apar în", "This is your listing. Buyers’ messages appear in")} <Link href="/mesaje" className="underline">{L("Mesaje", "Messages")}</Link>.</p>
            ) : existingConversation ? (
              <Link href={`/mesaje/${existingConversation}`} className={btnCls("primary", "min-h-[52px] text-base")}>
                {L("Continuă conversația", "Continue the conversation")}
              </Link>
            ) : user ? (
              <ActionForm action={startConversation} className="flex flex-col gap-3">
                <input type="hidden" name="listingId" value={l.id} />
                <VisitSlots />
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-ink-600">
                  {L("Mesajul tău", "Your message")}
                  <textarea name="body" rows={4} required className={inputCls} defaultValue={L(`Bună ziua, ${l.ownerFirstName}! Sunt interesat de locuință. Când ar fi posibilă o vizionare?`, `Hello ${l.ownerFirstName}! I am interested in your home. When could I come for a viewing?`)} />
                </label>
                <Submit>{L("Trimite mesaj proprietarului", "Message the owner")}</Submit>
              </ActionForm>
            ) : (
              <Link href={`/cont/inregistrare?rol=buyer`} className={btnCls("primary", "min-h-[52px] text-center text-base")}>
                {L("Fă-ți cont ca să-i scrii proprietarului", "Create an account to message the owner")}
              </Link>
            )}
            {!isOwner && <FavoriteButton listingId={l.id} initial={Boolean(fav)} variant="wide" />}
            <p className="text-center text-[13px] text-ink-600">{L("Telefonul tău nu e afișat. Agenții nu au voie să contacteze proprietarii.", "Your phone number is never shown. Agents may not contact owners.")}</p>
          </div>
          <div className="rounded-2xl bg-gold-50 px-[18px] py-4 text-sm leading-normal text-gold-800">
            <b>{L("Sfat:", "Tip:")}</b>{" "}
            {L(
              "nu plăti nimic în avans. Plata se face doar la notar. Cere extrasul CF actualizat înainte de antecontract.",
              "never pay anything in advance. Payment happens only at the notary. Ask for an up-to-date land register extract before the pre-contract.",
            )}
          </div>
        {!isOwner && (
          <details className="rounded-2xl border border-ink-200 bg-white p-4 text-sm">
            <summary className="cursor-pointer font-medium">{L("Mi s-a cerut comision / e agent", "I was asked for commission / it is an agent")}</summary>
            <ActionForm action={reportListing} className="mt-3 space-y-3">
              <input type="hidden" name="listingId" value={l.id} />
              <select name="reason" className={inputCls} defaultValue="">
                <option value="" disabled>{L("Motivul", "Reason")}</option>
                <option value="agent">{L("Vânzătorul e agent / intermediar", "The seller is an agent / middleman")}</option>
                <option value="comision">{L("Mi s-a cerut comision sau taxă", "I was asked for a commission or fee")}</option>
                <option value="frauda">{L("Pare înșelătorie", "Looks like fraud")}</option>
                <option value="altul">{L("Altceva", "Something else")}</option>
              </select>
              <textarea name="details" rows={3} className={inputCls} placeholder={L("Ce s-a întâmplat (opțional)", "What happened (optional)")} />
              <Submit variant="ghost">{L("Trimite raportarea", "Send report")}</Submit>
            </ActionForm>
          </details>
        )}
        </aside>
      </div>
    </div>
  );
}
