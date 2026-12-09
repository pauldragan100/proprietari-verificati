import "server-only";
import { sql } from "./db";

export type PublicListing = {
  id: string;
  title: string;
  priceEur: number;
  rooms: number;
  areaM2: string;
  sector: string | null;
  kind: string;
  coverId: string | null;
  publishedAt: Date | null;
};

export type ListingFilters = { sector?: string; rooms?: number; maxPrice?: number; minPrice?: number };

export async function searchListings(f: ListingFilters, limit = 48): Promise<PublicListing[]> {
  return sql<PublicListing[]>`
    select l.id, l.title, l.price_eur, l.rooms, l.area_m2, p.sector, p.kind, l.published_at,
           (select ph.id from listing_photos ph where ph.listing_id = l.id order by position limit 1) as cover_id
    from listings l
    join properties p on p.id = l.property_id
    join users u on u.id = l.owner_id and u.status = 'active'
    where l.status = 'published'
      ${f.sector ? sql`and p.sector = ${f.sector}` : sql``}
      ${f.rooms ? (f.rooms >= 4 ? sql`and l.rooms >= 4` : sql`and l.rooms = ${f.rooms}`) : sql``}
      ${f.maxPrice ? sql`and l.price_eur <= ${f.maxPrice}` : sql``}
      ${f.minPrice ? sql`and l.price_eur >= ${f.minPrice}` : sql``}
    order by l.published_at desc nulls last
    limit ${limit}`;
}
