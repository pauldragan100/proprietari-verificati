import "server-only";
import { sql } from "./db";
import type { ListingMode } from "./text";

export type PublicListing = {
  id: string;
  title: string;
  mode: ListingMode;
  priceEur: number;
  rooms: number;
  areaM2: string;
  floor: string | null;
  county: string;
  locality: string | null;
  sector: string | null;
  kind: string;
  coverId: string | null;
  publishedAt: Date | null;
  isNew: boolean;
  isFav: boolean;
};

export type ListingSort = "noi" | "asc" | "desc";
export type ListingFilters = {
  mode?: ListingMode;
  county?: string;
  sector?: string;
  rooms?: number;
  maxPrice?: number;
  minPrice?: number;
  q?: string;
  sort?: ListingSort;
  excludeId?: string;
  /** Cine caută: marchează anunțurile salvate la favorite. */
  userId?: string;
  /** Doar favoritele acestui utilizator. */
  favoritesOf?: string;
};

export async function searchListings(f: ListingFilters, limit = 48): Promise<PublicListing[]> {
  const like = f.q ? `%${f.q.replace(/[%_\\]/g, "")}%` : null;
  const order =
    f.sort === "asc"
      ? sql`l.price_eur asc`
      : f.sort === "desc"
        ? sql`l.price_eur desc`
        : f.favoritesOf
          ? sql`fav_at desc`
          : sql`l.published_at desc nulls last`;
  const viewer = f.userId ?? f.favoritesOf ?? null;
  return sql<PublicListing[]>`
    select l.id, l.title, l.mode, l.price_eur, l.rooms, l.area_m2, l.floor, p.county, p.locality, p.sector, p.kind, l.published_at,
           coalesce(l.published_at > now() - interval '7 days', false) as is_new,
           fv.created_at is not null as is_fav, fv.created_at as fav_at,
           (select ph.id from listing_photos ph where ph.listing_id = l.id order by position limit 1) as cover_id
    from listings l
    join properties p on p.id = l.property_id
    join users u on u.id = l.owner_id and u.status = 'active'
    left join favorites fv on fv.listing_id = l.id and fv.user_id = ${viewer}
    where l.status = 'published'
      ${f.favoritesOf ? sql`and fv.user_id is not null` : sql``}
      ${f.mode ? sql`and l.mode = ${f.mode}` : sql``}
      ${f.county ? sql`and p.county = ${f.county}` : sql``}
      ${f.sector ? sql`and p.sector = ${f.sector}` : sql``}
      ${f.rooms ? (f.rooms >= 4 ? sql`and l.rooms >= 4` : sql`and l.rooms = ${f.rooms}`) : sql``}
      ${f.maxPrice ? sql`and l.price_eur <= ${f.maxPrice}` : sql``}
      ${f.minPrice ? sql`and l.price_eur >= ${f.minPrice}` : sql``}
      ${like ? sql`and (l.title ilike ${like} or l.description ilike ${like} or p.sector ilike ${like} or p.locality ilike ${like} or p.county ilike ${like})` : sql``}
      ${f.excludeId ? sql`and l.id <> ${f.excludeId}` : sql``}
    order by ${order}
    limit ${limit}`;
}

export async function favoriteCount(userId: string): Promise<number> {
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from favorites fv join listings l on l.id = fv.listing_id
    where fv.user_id = ${userId} and l.status = 'published'`;
  return n;
}
