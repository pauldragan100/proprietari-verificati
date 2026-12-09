import Link from "next/link";
import type { PublicListing } from "@/lib/listings";
import { formatEur } from "@/lib/text";
import { VerifiedBadge } from "./ui";

export function ListingCard({ l }: { l: PublicListing }) {
  return (
    <Link href={`/anunturi/${l.id}`} className="group overflow-hidden rounded-xl border border-stone-200 bg-white">
      {l.coverId ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/foto/${l.coverId}`} alt="" className="aspect-[4/3] w-full object-cover" />
      ) : (
        <div className="aspect-[4/3] w-full bg-stone-100" />
      )}
      <div className="space-y-1 p-4">
        <VerifiedBadge />
        <p className="pt-1 font-medium group-hover:underline">{l.title}</p>
        <p className="text-sm text-stone-600">
          {l.rooms} {l.rooms === 1 ? "cameră" : "camere"} · {Number(l.areaM2)} m² · {l.sector}
        </p>
        <p className="text-lg font-semibold">{formatEur(l.priceEur)}</p>
      </div>
    </Link>
  );
}
