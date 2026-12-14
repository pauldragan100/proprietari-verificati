import "server-only";
import { cookies } from "next/headers";
import { sql } from "./db";
import { freeSlots, openHousesFor, MAX_ROUTE_STOPS, OPEN_HOUSE_VISIT_MIN } from "./viewings";
import { planRoute, type Candidate, type Plan, type TravelMode } from "./route-plan";
import { propertyPoint, travelMatrix } from "./geo-route";
import { addDays, DAY, localDay, localToUtc, MIN } from "./time";

export const ROUTE_COOKIE = "traseu";

/** Locuințele adăugate „la traseu” (cookie, max. MAX_ROUTE_STOPS). */
export async function readRouteBasket(): Promise<string[]> {
  const v = (await cookies()).get(ROUTE_COOKIE)?.value ?? "";
  return v.split(",").filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, MAX_ROUTE_STOPS);
}

export type RouteListing = {
  id: string;
  title: string;
  county: string;
  locality: string | null;
  sector: string | null;
  propertyId: string;
  ownerId: string;
  coverId: string | null;
};

export async function routeListings(ids: string[], visitorId: string): Promise<RouteListing[]> {
  if (!ids.length) return [];
  const rows = await sql<RouteListing[]>`
    select l.id, l.title, p.county, p.locality, p.sector, p.id as property_id, l.owner_id,
           (select ph.id from listing_photos ph where ph.listing_id = l.id order by position limit 1) as cover_id
    from listings l join properties p on p.id = l.property_id
    where l.id = any(${ids}::uuid[]) and l.status = 'published' and l.owner_id <> ${visitorId}`;
  return ids.map((id) => rows.find((r) => r.id === id)).filter(Boolean) as RouteListing[];
}

export type RouteProposal = {
  plan: Plan;
  listings: RouteListing[];
  /** Pentru fiecare anunț: câte variante libere avea în ziua aleasă (-1: are deja o vizionare programată). */
  options: Record<string, number>;
  travelSource: "osrm" | "estimate";
  approxIds: string[];
};

/** Propune traseul: ce intervale sunt libere în ziua aleasă la fiecare locuință și în ce ordine merită văzute. */
export async function proposeRoute(a: {
  visitorId: string;
  listingIds: string[];
  day: string;
  fromMin: number;
  toMin: number;
  mode: TravelMode;
}): Promise<RouteProposal> {
  const listings = (await routeListings(a.listingIds, a.visitorId)).slice(0, MAX_ROUTE_STOPS);
  const now = Date.now();
  const dayStart = localToUtc(a.day, a.fromMin).getTime();
  const dayEnd = localToUtc(a.day, a.toMin).getTime();
  const daysAhead = Math.max(1, Math.ceil((localToUtc(addDays(a.day, 1), 0).getTime() - now) / DAY) + 1);

  const already = new Set(
    (await sql<{ listingId: string }[]>`
      select listing_id from viewings where visitor_id = ${a.visitorId} and listing_id = any(${listings.map((l) => l.id)}::uuid[])
        and status in ('pending', 'confirmed') and ends_at > now()`).map((r) => r.listingId),
  );
  const stops = await Promise.all(
    listings.map(async (l) => {
      if (already.has(l.id)) return { id: l.id, candidates: [] as Candidate[] };
      const [slots, ohs] = await Promise.all([freeSlots(l.id, a.visitorId, { days: daysAhead }), openHousesFor(l.id, a.visitorId)]);
      const c: Candidate[] = [
        ...slots.filter((s) => localDay(s.start) === a.day && s.start >= dayStart && s.end <= dayEnd),
        ...ohs
          .filter((o) => !o.mine && (o.capacity == null || o.taken < o.capacity) && localDay(o.startsAt) === a.day)
          .map((o) => ({ start: Math.max(o.startsAt.getTime(), dayStart), end: Math.min(o.endsAt.getTime(), dayEnd), flexible: true, openHouseId: o.id }))
          .filter((o) => o.end - o.start >= OPEN_HOUSE_VISIT_MIN * MIN),
      ];
      return { id: l.id, candidates: c };
    }),
  );
  // Coordonatele se cer pe rând (Nominatim acceptă o cerere pe secundă).
  const points: Awaited<ReturnType<typeof propertyPoint>>[] = [];
  for (const l of listings) points.push(await propertyPoint(l.propertyId));
  const { ms, source } = await travelMatrix(points, a.mode);
  const plan = planRoute(stops, ms, { startAfter: Math.max(dayStart, now), openHouseVisitMs: OPEN_HOUSE_VISIT_MIN * MIN, marginMs: 5 * MIN });
  return {
    plan,
    listings,
    options: Object.fromEntries(stops.map((s) => [s.id, already.has(s.id) ? -1 : s.candidates.length])),
    travelSource: source,
    approxIds: listings.filter((_, i) => !points[i].exact).map((l) => l.id),
  };
}
