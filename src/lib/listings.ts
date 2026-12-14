import "server-only";
import { sql } from "./db";

export type PublicListing = {
  id: string;
  title: string;
  priceEur: number;
  rooms: number;
  areaM2: string;
  floor: string | null;
  sector: string | null;
  kind: string;
  coverId: string | null;
  publishedAt: Date | null;
  isNew: boolean;
};

export type ListingSort = "noi" | "asc" | "desc";
export type ListingFilters = {
  sector?: string;
  rooms?: number;
  maxPrice?: number;
  minPrice?: number;
  q?: string;
  sort?: ListingSort;
  excludeId?: string;
};

export async function searchListings(f: ListingFilters, limit = 48): Promise<PublicListing[]> {
  const like = f.q ? `%${f.q.replace(/[%_\\]/g, "")}%` : null;
  const order =
    f.sort === "asc"
      ? sql`l.price_eur asc`
      : f.sort === "desc"
        ? sql`l.price_eur desc`
        : sql`l.published_at desc nulls last`;
  return sql<PublicListing[]>`
    select l.id, l.title, l.price_eur, l.rooms, l.area_m2, l.floor, p.sector, p.kind, l.published_at,
           coalesce(l.published_at > now() - interval '7 days', false) as is_new,
           (select ph.id from listing_photos ph where ph.listing_id = l.id order by position limit 1) as cover_id
    from listings l
    join properties p on p.id = l.property_id
    join users u on u.id = l.owner_id and u.status = 'active'
    where l.status = 'published'
      ${f.sector ? sql`and p.sector = ${f.sector}` : sql``}
      ${f.rooms ? (f.rooms >= 4 ? sql`and l.rooms >= 4` : sql`and l.rooms = ${f.rooms}`) : sql``}
      ${f.maxPrice ? sql`and l.price_eur <= ${f.maxPrice}` : sql``}
      ${f.minPrice ? sql`and l.price_eur >= ${f.minPrice}` : sql``}
      ${like ? sql`and (l.title ilike ${like} or l.description ilike ${like} or p.sector ilike ${like})` : sql``}
      ${f.excludeId ? sql`and l.id <> ${f.excludeId}` : sql``}
    order by ${order}
    limit ${limit}`;
}
