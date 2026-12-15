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
  /** Publicat de echipă, proprietarul încă neverificat: fără insigna „Proprietar verificat”. */
  awaitingOwner: boolean;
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
  /** apartament / casa */
  kind?: "apartament" | "casa";
  minArea?: number;
  sort?: ListingSort;
  /** Pentru paginare. */
  offset?: number;
  excludeId?: string;
  /** Cine caută: marchează anunțurile salvate la favorite. */
  userId?: string;
  /** Doar favoritele acestui utilizator. */
  favoritesOf?: string;
};

/** Condițiile comune pentru căutare și numărare. */
function whereClause(f: ListingFilters, viewer: string | null) {
  const words = (f.q ?? "").replace(/[%_\\]/g, "").split(/\s+/).filter((w) => w.length >= 2).slice(0, 5);
  return sql`
    from listings l
    join properties p on p.id = l.property_id
    join users u on u.id = l.owner_id and u.status = 'active'
    left join favorites fv on fv.listing_id = l.id and fv.user_id = ${viewer}
    where l.status = 'published'
      ${f.favoritesOf ? sql`and fv.user_id is not null` : sql``}
      ${f.mode ? sql`and l.mode = ${f.mode}` : sql``}
      ${f.county ? sql`and p.county = ${f.county}` : sql``}
      ${f.sector ? sql`and p.sector = ${f.sector}` : sql``}
      ${f.kind ? sql`and p.kind = ${f.kind}` : sql``}
      ${f.rooms ? (f.rooms >= 4 ? sql`and l.rooms >= 4` : sql`and l.rooms = ${f.rooms}`) : sql``}
      ${f.minArea ? sql`and l.area_m2 >= ${f.minArea}` : sql``}
      ${f.maxPrice ? sql`and l.price_eur <= ${f.maxPrice}` : sql``}
      ${f.minPrice ? sql`and l.price_eur >= ${f.minPrice}` : sql``}
      ${words.reduce(
        // Fiecare cuvânt trebuie să apară undeva, cu sau fără diacritice (PV-26).
        (acc, w) => sql`${acc} and pv_fold(l.title || ' ' || l.description || ' ' || coalesce(p.sector, '') || ' ' || coalesce(p.locality, '') || ' ' || p.county) like ${"%" + fold(w) + "%"}`,
        sql``,
      )}
      ${f.excludeId ? sql`and l.id <> ${f.excludeId}` : sql``}`;
}

/** Aceeași transformare ca funcția SQL pv_fold. */
export function fold(t: string): string {
  return t.toLowerCase().replace(/[ăâ]/g, "a").replace(/î/g, "i").replace(/[șş]/g, "s").replace(/[țţ]/g, "t").replace(/[á]/g, "a").replace(/é/g, "e").replace(/í/g, "i").replace(/ó/g, "o").replace(/[úü]/g, "u");
}

export async function searchListings(f: ListingFilters, limit = 48): Promise<PublicListing[]> {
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
    select l.id, l.title, l.mode, l.price_eur, l.rooms, l.area_m2, l.floor, p.county, p.locality, p.sector, p.kind, l.published_at, l.awaiting_owner,
           coalesce(l.published_at > now() - interval '7 days', false) as is_new,
           fv.created_at is not null as is_fav, fv.created_at as fav_at,
           (select ph.id from listing_photos ph where ph.listing_id = l.id order by position limit 1) as cover_id
    ${whereClause(f, viewer)}
    order by ${order}, l.id
    limit ${limit} offset ${f.offset ?? 0}`;
}

export async function countListings(f: ListingFilters): Promise<number> {
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n ${whereClause(f, f.userId ?? f.favoritesOf ?? null)}`;
  return n;
}

export async function favoriteCount(userId: string): Promise<number> {
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from favorites fv join listings l on l.id = fv.listing_id
    where fv.user_id = ${userId} and l.status = 'published'`;
  return n;
}
