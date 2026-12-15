import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import Link from "next/link";
import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { formatEur, formatPrice, type ListingMode } from "@/lib/text";
import { getLocale } from "@/lib/locale";
import { placeText } from "@/lib/ro-geo";
import { makeL } from "@/lib/i18n";
import { FavoriteButton } from "@/components/favorite-button";
import { ViewingBooker } from "@/components/viewing-booker";
import { freeSlots, groupByDay, MAX_ROUTE_STOPS, openHousesFor, viewingConfig } from "@/lib/viewings";
import { readRouteBasket } from "@/lib/route";
import { toggleRouteStop } from "@/app/actions/viewings";
import { fmtDayShort, fmtTime } from "@/lib/time";
import { ActionForm, Submit } from "@/components/form";
import { btnCls, inputCls } from "@/components/ui";
import { StatusBadge, TeamBadge, VerifiedBadge } from "@/components/badges";
import { Gallery } from "@/components/gallery";
import { ListingCard, PLACEHOLDER_PHOTO } from "@/components/listing-card";
import { searchListings } from "@/lib/listings";
import { reportListing } from "@/app/actions/reports";
import { startConversation } from "@/app/actions/messages";

/** Titlu, descriere, imagine Open Graph și URL canonic pentru fiecare anunț (PV-30). */
export async function generateMetadata({ params }: PageProps<"/anunturi/[id]">): Promise<Metadata> {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return {};
  const [l] = await sql<{ title: string; description: string; priceEur: number; mode: ListingMode; county: string; locality: string | null; sector: string | null; status: string; ownerStatus: string; coverId: string | null }[]>`
    select l.title, l.description, l.price_eur, l.mode, p.county, p.locality, p.sector, l.status, u.status as owner_status,
           (select ph.id from listing_photos ph where ph.listing_id = l.id order by position limit 1) as cover_id
    from listings l join properties p on p.id = l.property_id join users u on u.id = l.owner_id where l.id = ${id}`;
  if (!l || l.status !== "published" || l.ownerStatus !== "active") return { robots: { index: false } };
  const locale = await getLocale();
  const title = `${l.title} · ${formatPrice(l.priceEur, l.mode, locale)}`;
  const description = `${placeText(l, locale)} · ${l.description.replace(/\s+/g, " ").slice(0, 150)}`;
  const images = l.coverId ? [{ url: `${SITE_URL}/api/foto/${l.coverId}?m=1`, width: 800, height: 600 }] : undefined;
  return {
    title,
    description,
    alternates: { canonical: `/anunturi/${id}` },
    openGraph: { type: "website", url: `${SITE_URL}/anunturi/${id}`, title, description, images, siteName: SITE_NAME },
    twitter: { card: images ? "summary_large_image" : "summary", title, description },
  };
}

type Detail = {
  id: string;
  ownerStatus: string;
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
  awaitingOwner: boolean;
  preparedByTeam: boolean;
  publishedAt: Date | null;
};

export default async function Page({ params, searchParams }: PageProps<"/anunturi/[id]">) {
  const { id } = await params;
  const { muta } = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const user = await getCurrentUser();
  const locale = await getLocale();
  const L = makeL(locale);
  const [l] = await sql<Detail[]>`
    select l.id, l.owner_id, l.title, l.mode, l.description, l.price_eur, l.rooms, l.area_m2, l.floor, l.year_built,
           l.status, p.county, p.locality, p.sector, p.kind, split_part(u.full_name, ' ', 1) as owner_first_name, l.published_at, l.awaiting_owner, l.prepared_by_team, u.status as owner_status
    from listings l join properties p on p.id = l.property_id join users u on u.id = l.owner_id
    where l.id = ${id}`;
  if (!l) notFound();
  // Anunț publicat de echipă, nepreluat încă de proprietar: nu afișăm numele contului echipei.
  if (l.awaitingOwner) l.ownerFirstName = L("Echipa", "The team");
  const isOwner = user?.id === l.ownerId;
  // Anunțurile unui cont suspendat sau închis nu mai sunt publice (PV-22).
  if ((l.status !== "published" || l.ownerStatus !== "active") && !isOwner && user?.role !== "admin") notFound();
  const photos = await sql<{ id: string }[]>`select id from listing_photos where listing_id = ${id} order by position`;
  const priceHistory = await sql<{ priceEur: number; changedAt: Date }[]>`
    select price_eur, changed_at from listing_price_history where listing_id = ${id} order by changed_at`;
  const [conv] = user && !isOwner
    ? await sql<{ id: string }[]>`select id from conversations where listing_id = ${id} and buyer_id = ${user.id}`
    : [];
  const existingConversation = conv?.id ?? null;

  const [similar, [fav]] = await Promise.all([
    searchListings({ mode: l.mode, county: l.county, excludeId: l.id, userId: user?.id }, 3),
    user ? sql<{ x: number }[]>`select 1 as x from favorites where user_id = ${user.id} and listing_id = ${id}` : Promise.resolve([]),
  ]);
  // Programări: orele libere ale proprietarului, open house-urile și traseul vizitatorului.
  const [slots, openHouses, vcfg, basket, [moving]] = await Promise.all([
    !isOwner ? freeSlots(id, user?.id ?? null) : Promise.resolve([]),
    openHousesFor(id, user?.id ?? null),
    viewingConfig(id),
    readRouteBasket(),
    user && typeof muta === "string" && /^[0-9a-f-]{36}$/.test(muta)
      ? sql<{ id: string }[]>`select id from viewings where id = ${muta} and visitor_id = ${user.id} and listing_id = ${id} and kind = 'slot' and status in ('pending','confirmed')`
      : Promise.resolve([]),
  ]);
  const myViewings = user && !isOwner
    ? await sql<{ id: string; startsAt: Date; status: string; kind: string }[]>`
        select id, starts_at, status, kind from viewings where listing_id = ${id} and visitor_id = ${user.id}
          and status in ('pending','confirmed') and ends_at > now() order by starts_at`
    : [];
  const bookerDays = groupByDay(slots).map((d) => ({
    day: d.day,
    label: fmtDayShort(d.day, locale),
    slots: d.slots.map((s) => ({ start: s.start, label: fmtTime(s.start, locale) })),
  }));
  const ohFmt = (s: Date, e: Date) => `${fmtDayShort(s, locale)}, ${fmtTime(s, locale)}–${fmtTime(e, locale)}`;
  const bookerOpenHouses = openHouses.map((o) => ({
    id: o.id,
    label: ohFmt(o.startsAt, o.endsAt),
    placesLeft: o.capacity == null ? null : Math.max(0, o.capacity - o.taken),
    mine: o.mine,
    // Nota (interfon, etaj) e doar pentru cei înscriși, nu pentru orice cont.
    note: o.mine ? o.note : null,
  }));
  const inRoute = basket.includes(id);
  const bookable = vcfg.settings.enabled && (bookerDays.length > 0 || openHouses.length > 0);
  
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
          <Gallery photos={photoUrls} badge={l.awaitingOwner ? <TeamBadge solid /> : <VerifiedBadge solid />} />
          {photos.length === 0 && (
            <p className="mt-2 text-xs text-ink-500">{L("Fotografie ilustrativă: proprietarul nu a încărcat încă poze.", "Illustrative photo: the owner has not uploaded photos yet.")}</p>
          )}

          {l.awaitingOwner ? (
            <div className="mt-6 flex flex-wrap gap-2">
              <TeamBadge />
              <VerifiedBadge label={L("0% comision", "0% commission")} />
            </div>
          ) : (
            <div className="mt-6 flex flex-wrap gap-2">
              <Link href="/cum-verificam" className="no-underline"><VerifiedBadge label={L("Identitate confirmată de echipă", "ID confirmed by our team")} /></Link>
              <Link href="/cum-verificam" className="no-underline"><VerifiedBadge label={L("Extras CF verificat", "Land register checked")} /></Link>
              <VerifiedBadge label={L("0% comision", "0% commission")} />
            </div>
          )}
          <h1 className="mb-1.5 mt-3.5 text-[32px] font-extrabold leading-tight tracking-[-0.01em]">{l.title}</h1>
          {l.status === "published" && (
            <script
              type="application/ld+json"
              // Date structurate pentru motoarele de căutare (PV-30); fără adresa exactă.
              dangerouslySetInnerHTML={{
                __html: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "RealEstateListing",
                  name: l.title,
                  url: `${SITE_URL}/anunturi/${l.id}`,
                  datePosted: l.publishedAt ? new Date(l.publishedAt).toISOString() : undefined,
                  image: photos.slice(0, 5).map((p) => `${SITE_URL}/api/foto/${p.id}`),
                  offers: { "@type": "Offer", price: l.priceEur, priceCurrency: "EUR", businessFunction: l.mode === "inchiriere" ? "http://purl.org/goodrelations/v1#LeaseOut" : "http://purl.org/goodrelations/v1#Sell" },
                  contentLocation: { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: l.locality ?? l.sector ?? l.county, addressRegion: l.county, addressCountry: "RO" } },
                }).replace(/</g, "\\u003c"),
              }}
            />
          )}
          <p className="text-ink-600">{kindLabel} {l.mode === "inchiriere" ? L("de închiriat", "for rent") : L("de vânzare", "for sale")} · {where}</p>
          <div className="mt-3.5 flex flex-wrap items-baseline gap-3">
            <span className="text-4xl font-extrabold">{formatPrice(l.priceEur, l.mode, locale)}</span>
            {area > 0 && l.mode === "vanzare" && <span className="font-semibold text-ink-600">{formatEur(Math.round(l.priceEur / area), locale)}/m²</span>}
          </div>
          {priceHistory.length > 1 && (
            <p className="mt-1 text-sm text-ink-600">
              {L("Istoric preț", "Price history")}:{" "}
              {priceHistory.map((h) => `${formatPrice(h.priceEur, l.mode, locale)} (${new Date(h.changedAt).toLocaleDateString(locale === "ro" ? "ro-RO" : "en-GB", { timeZone: "Europe/Bucharest" })})`).join(" → ")}
            </p>
          )}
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

          {l.awaitingOwner ? (
          <div className="mt-7 rounded-[20px] border border-ink-200 bg-ink-50 px-6 py-[22px]">
            <h2 className="mb-2 text-[19px] font-bold">{L("Anunț adăugat de echipă", "Listing added by our team")}</h2>
            <p className="text-[15px] leading-snug text-ink-700">
              {L(
                "Proprietarul ne-a cerut să publicăm anunțul în numele lui. Identitatea lui și extrasul de carte funciară sunt încă în curs de verificare; până atunci anunțul nu are insigna „Proprietar verificat”, iar mesajele le primește echipa și i le transmite proprietarului.",
                "The owner asked us to publish this listing on their behalf. Their identity and land register extract are still being verified; until then the listing does not have the “Verified owner” badge, and our team receives messages and passes them on to the owner.",
              )}
            </p>
          </div>
          ) : (
          <div className="mt-7 rounded-[20px] border border-gold-200 bg-gold-50 px-6 py-[22px]">
            <h2 className="mb-3.5 text-[19px] font-bold text-gold-700">{L("Ce am verificat la acest anunț", "What we checked for this listing")}</h2>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3.5 text-[15px] leading-snug">
              <div><b>✓ {L("Identitatea", "Identity")}</b><br /><span className="text-ink-600">{L("Numele vânzătorului, confirmat", "The seller’s name, confirmed")}</span></div>
              <div><b>✓ {L("Proprietatea", "Ownership")}</b><br /><span className="text-ink-600">{L("Vânzătorul apare ca proprietar în extrasul CF", "The seller is listed as owner in the land register")}</span></div>
              <div><b>✓ {L("Fără agenție", "No agency")}</b><br /><span className="text-ink-600">{L("Declarație că nu există contract de intermediere", "Signed statement that no agency contract exists")}</span></div>
            </div>
            {l.preparedByTeam && <p className="mt-3 text-sm text-ink-600">{L("Anunțul a fost pregătit de echipă la cererea proprietarului.", "This listing was prepared by our team at the owner’s request.")}</p>}
          </div>
          )}

          {similar.length > 0 && (
            <>
              <h2 className="mb-3.5 mt-8 text-[21px] font-bold">{L("Anunțuri asemănătoare", "Similar listings")}</h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
                {similar.map((s) => <ListingCard key={s.id} l={s} />)}
              </div>
            </>
          )}
        </div>

        <aside className="flex min-w-0 flex-[1_1_330px] flex-col gap-4">
          {l.status === "published" && (
            <section id="vizionare" className="flex flex-col gap-3.5 rounded-[20px] border border-ink-200 p-[22px] shadow-[0_14px_36px_rgba(14,26,51,.08)]">
              <h2 className="text-[19px] font-bold">{L("Vizionare", "Viewing")}</h2>
              {isOwner ? (
                <>
                  <p className="text-sm text-ink-600">
                    {vcfg.hours.length
                      ? L("Cumpărătorii își aleg singuri o oră din programul tău.", "Buyers pick a time from your schedule themselves.")
                      : L("Setează orele în care poți primi vizitatori, ca să se programeze singuri.", "Set the hours when you can receive visitors so they can book themselves.")}
                  </p>
                  <Link href={`/proprietar/anunt/${l.id}/vizionari`} className={btnCls("primary")}>
                    {L("Program de vizionări și open house", "Viewing hours and open house")}
                  </Link>
                </>
              ) : !user ? (
                <>
                  <p className="text-sm text-ink-600">
                    {bookable
                      ? L(`${bookerDays.length} zile cu ore libere${openHouses.length ? " și open house" : ""}. Programarea e gratuită.`, `${bookerDays.length} days with free times${openHouses.length ? " and an open house" : ""}. Booking is free.`)
                      : L("Proprietarul încă nu și-a setat orele de vizionare.", "The owner has not set viewing hours yet.")}
                  </p>
                  <Link href={`/cont/inregistrare?rol=buyer`} className={btnCls("primary", "text-center")}>
                    {L("Fă-ți cont ca să programezi o vizionare", "Create an account to book a viewing")}
                  </Link>
                </>
              ) : (
                <>
                  {myViewings.length > 0 && !moving && (
                    <div className="rounded-xl bg-gold-50 p-3 text-sm text-gold-900">
                      {myViewings.map((v) => (
                        <div key={v.id}>
                          ✓ {v.status === "pending" ? L("Ai cerut vizionarea", "You requested a viewing") : L("Vizionare programată", "Viewing booked")}:{" "}
                          <b>{fmtDayShort(v.startsAt, locale)}, {fmtTime(v.startsAt, locale)}</b>
                        </div>
                      ))}
                      <div className="mt-1 flex flex-wrap gap-3">
                        {myViewings.filter((v) => v.kind === "slot").slice(0, 1).map((v) => (
                          <Link key={v.id} href={`/anunturi/${l.id}?muta=${v.id}#vizionare`} className="font-bold underline">{L("Mută la altă oră", "Move to another time")}</Link>
                        ))}
                        <Link href="/vizionari" className="font-bold underline">{L("Vezi vizionările mele", "See my viewings")}</Link>
                      </div>
                    </div>
                  )}
                  {myViewings.length > 0 && !moving ? null : bookable ? (
                    <ViewingBooker
                      listingId={l.id}
                      days={bookerDays}
                      openHouses={moving ? [] : bookerOpenHouses}
                      replaceId={moving?.id}
                      autoConfirm={vcfg.settings.autoConfirm}
                    />
                  ) : (
                    <p className="text-sm text-ink-600">
                      {L("Proprietarul încă nu și-a setat orele de vizionare. Scrie-i mai jos și propune o oră.", "The owner has not set viewing hours yet. Message them below and suggest a time.")}
                    </p>
                  )}
                  {!moving && (
                    <form action={toggleRouteStop} className="flex flex-col gap-1.5 border-t border-ink-200 pt-3">
                      <input type="hidden" name="listingId" value={l.id} />
                      {!inRoute && <input type="hidden" name="go" value={basket.length >= 1 ? "1" : "0"} />}
                      <button
                        className={btnCls("ghost", "w-full")}
                        disabled={!inRoute && basket.length >= MAX_ROUTE_STOPS}
                      >
                        {inRoute ? L("✓ În traseul tău (scoate)", "✓ In your route (remove)") : L("Adaugă la traseul de vizionări", "Add to my viewing route")}
                      </button>
                      <p className="text-xs text-ink-600">
                        {L(
                          `Vrei să vezi mai multe locuințe în aceeași zi? Adaugă-le la traseu și îți propunem ordinea cu cel mai puțin drum (max. ${MAX_ROUTE_STOPS}).`,
                          `Want to see several homes on the same day? Add them to your route and we suggest the order with the least travel (max. ${MAX_ROUTE_STOPS}).`,
                        )}{" "}
                        {basket.length > 0 && (
                          <Link href="/vizionari/traseu" className="font-bold underline">
                            {L(`Traseul tău (${basket.length})`, `Your route (${basket.length})`)}
                          </Link>
                        )}
                      </p>
                    </form>
                  )}
                </>
              )}
            </section>
          )}
          <div className="flex flex-col gap-3.5 rounded-[20px] border border-ink-200 p-[22px] shadow-[0_14px_36px_rgba(14,26,51,.08)]">
            <div className="flex items-center gap-3">
              <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-navy-700 text-lg font-extrabold text-white">{initials}</span>
              <div>
                <b className="text-[17px]">{l.ownerFirstName}</b>
                {l.awaitingOwner ? (
                  <div className="text-[13px] font-bold text-ink-600">{L("Proprietar în curs de verificare", "Owner being verified")}</div>
                ) : (
                  <div className="text-[13px] font-bold text-gold-700">✓ {L("Proprietar verificat", "Verified owner")}</div>
                )}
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
