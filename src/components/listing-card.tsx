import Link from "next/link";
import type { PublicListing } from "@/lib/listings";
import { formatEur, formatPrice } from "@/lib/text";
import { TeamBadge, VerifiedBadge } from "./badges";
import { FavoriteButton } from "./favorite-button";
import { getLocale } from "@/lib/locale";
import { makeL, type Locale } from "@/lib/i18n";
import { placeText } from "@/lib/ro-geo";

/** Poză liberă de drepturi (Unsplash), folosită doar când anunțul nu are încă fotografii. */
export const PLACEHOLDER_PHOTO = "/img/placeholder.jpg";

export function roomsLabel(n: number, locale: Locale = "ro") {
  if (locale === "en") return n === 1 ? "studio" : `${n} rooms`;
  return n === 1 ? "garsonieră" : `${n} camere`;
}


export async function ListingCard({ l }: { l: PublicListing }) {
  const locale = await getLocale();
  const L = makeL(locale);
  const area = Number(l.areaM2);
  const specs = [roomsLabel(l.rooms, locale), `${area} m²`, l.floor ? `${L("etaj", "floor")} ${l.floor}` : null].filter(Boolean).join(" · ");
  return (
    <div className="group relative flex flex-col overflow-hidden rounded-[18px] border border-ink-200 bg-white text-ink-900 shadow-[0_6px_18px_rgba(14,26,51,.06)] transition-shadow hover:shadow-[0_14px_36px_rgba(14,26,51,.12)]">
      <Link href={`/anunturi/${l.id}`} className="flex flex-col text-ink-900 no-underline">
        <div className="relative aspect-[4/3] overflow-hidden bg-ink-100">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={l.coverId ? `/api/foto/${l.coverId}?m=1` : PLACEHOLDER_PHOTO}
            alt=""
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <span className="absolute left-3 top-3">
            {l.awaitingOwner ? <TeamBadge solid /> : <VerifiedBadge solid />}
          </span>
          <span className="absolute bottom-3 left-3 flex gap-1.5">
            {l.isNew && <span className="rounded-full bg-gold-400 px-2.5 py-1 text-xs font-extrabold text-gold-900">{L("Nou", "New")}</span>}
            {l.mode === "inchiriere" && (
              <span className="rounded-full bg-navy-900/85 px-2.5 py-1 text-xs font-extrabold text-white">{L("De închiriat", "For rent")}</span>
            )}
          </span>
        </div>
        <div className="flex flex-col gap-1 px-4 pb-4 pt-3.5">
          <span className="flex flex-wrap items-baseline gap-2">
            <span className="text-[21px] font-extrabold">{formatPrice(l.priceEur, l.mode, locale)}</span>
            {area > 0 && l.mode === "vanzare" && (
              <span className="text-[13px] font-semibold text-ink-600">{formatEur(Math.round(l.priceEur / area), locale)}/m²</span>
            )}
          </span>
          <span className="text-[15px] font-semibold leading-snug group-hover:underline">{l.title}</span>
          <span className="text-sm text-ink-600">{specs}</span>
          <span className="flex items-center gap-1 text-[13px] text-ink-600">
            <svg aria-hidden width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4}>
              <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
              <circle cx="12" cy="9.5" r="2.5" />
            </svg>
            {placeText(l, locale)}
          </span>
        </div>
      </Link>
      <span className="absolute right-2 top-2">
        <FavoriteButton listingId={l.id} initial={l.isFav} />
      </span>
    </div>
  );
}
