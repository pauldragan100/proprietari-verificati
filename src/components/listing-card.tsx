import Link from "next/link";
import type { PublicListing } from "@/lib/listings";
import { formatEur } from "@/lib/text";
import { VerifiedBadge } from "./ui";

/** Poză liberă de drepturi (Unsplash), folosită doar când anunțul nu are încă fotografii. */
export const PLACEHOLDER_PHOTO = "/img/placeholder.jpg";

export function roomsLabel(n: number) {
  return n === 1 ? "garsonieră" : `${n} camere`;
}

export function ListingCard({ l }: { l: PublicListing }) {
  const area = Number(l.areaM2);
  const specs = [roomsLabel(l.rooms), `${area} m²`, l.floor ? `etaj ${l.floor}` : null].filter(Boolean).join(" · ");
  return (
    <Link
      href={`/anunturi/${l.id}`}
      className="group flex flex-col overflow-hidden rounded-[18px] border border-ink-200 bg-white text-ink-900 no-underline shadow-[0_6px_18px_rgba(14,26,51,.06)] transition-shadow hover:shadow-[0_14px_36px_rgba(14,26,51,.12)]"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-ink-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={l.coverId ? `/api/foto/${l.coverId}` : PLACEHOLDER_PHOTO}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <span className="absolute left-3 top-3">
          <VerifiedBadge solid />
        </span>
        {l.isNew && (
          <span className="absolute bottom-3 left-3 rounded-full bg-gold-400 px-2.5 py-1 text-xs font-extrabold text-gold-900">Nou</span>
        )}
      </div>
      <div className="flex flex-col gap-1 px-4 pb-4 pt-3.5">
        <span className="flex flex-wrap items-baseline gap-2">
          <span className="text-[21px] font-extrabold">{formatEur(l.priceEur)}</span>
          {area > 0 && (
            <span className="text-[13px] font-semibold text-ink-600">{formatEur(Math.round(l.priceEur / area))}/m²</span>
          )}
        </span>
        <span className="text-[15px] font-semibold leading-snug group-hover:underline">{l.title}</span>
        <span className="text-sm text-ink-600">{specs}</span>
        {l.sector && (
          <span className="flex items-center gap-1 text-[13px] text-ink-600">
            <svg aria-hidden width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4}>
              <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
              <circle cx="12" cy="9.5" r="2.5" />
            </svg>
            {l.sector.startsWith("Sector") ? `București, ${l.sector}` : l.sector}
          </span>
        )}
      </div>
    </Link>
  );
}
