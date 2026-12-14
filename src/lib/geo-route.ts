import "server-only";
// Coordonatele exacte ale locuințelor și timpii de deplasare dintre ele, cu servicii gratuite OpenStreetMap:
//   * Nominatim (adresă → coordonate), max. 1 cerere pe secundă, cu User-Agent propriu;
//   * OSRM (timpi cu mașina între mai multe puncte).
// Ambele se pot înlocui cu servere proprii prin GEOCODER_URL / OSRM_URL (OSRM_URL=off le oprește).
// Dacă nu răspund, estimăm din distanța în linie dreaptă, ca traseul să meargă oricum.
import { sql } from "./db";
import { approxPosition } from "./geo";
import { estimateTravelMs, type TravelMode } from "./route-plan";
import { SITE_URL } from "./notifications";

const GEOCODER = process.env.GEOCODER_URL ?? "https://nominatim.openstreetmap.org";
const OSRM = process.env.OSRM_URL ?? "https://router.project-osrm.org";
const UA = `ProprietariVerificati/1.0 (+${SITE_URL})`;

export type Point = { lat: number; lng: number; exact: boolean };

let lastGeocode = 0;
async function politeWait() {
  const wait = lastGeocode + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastGeocode = Date.now();
}

async function geocode(q: string): Promise<{ lat: number; lng: number } | null> {
  await politeWait();
  try {
    const url = `${GEOCODER}/search?format=jsonv2&limit=1&countrycodes=ro&accept-language=ro&q=${encodeURIComponent(q)}`;
    const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(6000) });
    if (!r.ok) return null;
    const j = (await r.json()) as { lat: string; lon: string }[];
    return j[0] ? { lat: Number(j[0].lat), lng: Number(j[0].lon) } : null;
  } catch {
    return null;
  }
}

type Prop = { id: string; address: string; county: string; locality: string | null; sector: string | null; lat: number | null; lng: number | null; geocodeStatus: string | null; geocodedAt: Date | null };

/** Coordonatele locuinței; le calculează o dată și le păstrează (adresa nu se schimbă). */
export async function propertyPoint(propertyId: string): Promise<Point> {
  const [p] = await sql<Prop[]>`
    select id, address, county, locality, sector, lat, lng, geocode_status, geocoded_at from properties where id = ${propertyId}`;
  if (!p) throw new Error("proprietate inexistentă");
  // „approx”/„failed” se reîncearcă după o zi (poate serviciul era căzut).
  const fresh = p.geocodedAt && (p.geocodeStatus === "ok" || Date.now() - p.geocodedAt.getTime() < 86_400_000);
  if (fresh && p.lat != null && p.lng != null) return { lat: p.lat, lng: p.lng, exact: p.geocodeStatus === "ok" };

  const place = [p.address, p.sector, p.locality, p.county === p.locality ? null : p.county, "România"].filter(Boolean).join(", ");
  const hit = await geocode(place);
  if (hit) {
    await sql`update properties set lat = ${hit.lat}, lng = ${hit.lng}, geocode_status = 'ok', geocoded_at = now() where id = ${p.id}`;
    return { ...hit, exact: true };
  }
  const [lat, lng] = approxPosition(p.id, p.county, p.sector);
  await sql`update properties set lat = ${lat}, lng = ${lng}, geocode_status = 'approx', geocoded_at = now() where id = ${p.id}`;
  return { lat, lng, exact: false };
}

/** Matrice de timpi (ms) între puncte. Cu mașina întreabă OSRM; pe jos (sau dacă OSRM nu merge) estimează. */
export async function travelMatrix(points: Point[], mode: TravelMode): Promise<{ ms: number[][]; source: "osrm" | "estimate" }> {
  const estimate = () => points.map((a) => points.map((b) => estimateTravelMs(a, b, mode)));
  if (mode !== "masina" || OSRM === "off" || points.length < 2) return { ms: estimate(), source: "estimate" };
  try {
    const coords = points.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(";");
    const r = await fetch(`${OSRM}/table/v1/driving/${coords}?annotations=duration`, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) return { ms: estimate(), source: "estimate" };
    const j = (await r.json()) as { code: string; durations?: (number | null)[][] };
    if (j.code !== "Ok" || !j.durations) return { ms: estimate(), source: "estimate" };
    const est = estimate();
    // OSRM nu știe de trafic: adăugăm 30% plus 4 minute de parcare.
    return {
      ms: j.durations.map((row, i) => row.map((s, k) => (i === k ? 0 : s == null ? est[i][k] : s * 1000 * 1.3 + 4 * 60_000))),
      source: "osrm",
    };
  } catch {
    return { ms: estimate(), source: "estimate" };
  }
}

/** Link de navigare (OpenStreetMap) între adresele confirmate, în ordinea traseului. */
export function directionsUrl(points: { lat: number; lng: number }[], mode: TravelMode): string {
  if (points.length === 1) return `https://www.openstreetmap.org/?mlat=${points[0].lat}&mlon=${points[0].lng}#map=17/${points[0].lat}/${points[0].lng}`;
  const engine = mode === "pe_jos" ? "fossgis_osrm_foot" : "fossgis_osrm_car";
  const a = points[0];
  const b = points[points.length - 1];
  return `https://www.openstreetmap.org/directions?engine=${engine}&route=${a.lat}%2C${a.lng}%3B${b.lat}%2C${b.lng}`;
}

/** Google Maps acceptă și opriri intermediare; mulți oameni îl au deja pe telefon. */
export function googleMapsUrl(points: { lat: number; lng: number }[], mode: TravelMode): string {
  const fmt = (p: { lat: number; lng: number }) => `${p.lat},${p.lng}`;
  const dest = points[points.length - 1];
  const way = points.slice(0, -1).map(fmt).join("|");
  return `https://www.google.com/maps/dir/?api=1&travelmode=${mode === "pe_jos" ? "walking" : "driving"}&destination=${fmt(dest)}${way ? `&waypoints=${encodeURIComponent(way)}` : ""}`;
}
