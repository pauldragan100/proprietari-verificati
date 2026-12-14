// Traseul de vizionări într-o zi: alege ordinea locuințelor și orele, ca drumul să fie cât mai scurt
// și ziua să se termine cât mai devreme. Ex.: Unirii 55 → Unirii 63 → Decebal, nu înainte și înapoi.
//
// Problema e un „comis-voiajor cu ferestre de timp”. Un vizitator vede câteva locuințe pe zi,
// deci până la 7 încercăm toate ordinile (5.040); peste, alegem mereu cea mai apropiată următoare.

export type Candidate = {
  start: number;
  end: number;
  /** Open house: se poate veni oricând între start și end. */
  flexible?: boolean;
  openHouseId?: string;
};

export type Stop = { id: string; candidates: Candidate[] };

export type PlannedStop = {
  id: string;
  start: number;
  end: number;
  openHouseId?: string;
  /** Drumul de la vizionarea anterioară (0 pentru prima). */
  travelMs: number;
};

export type Plan = {
  stops: PlannedStop[];
  skipped: string[];
  travelMs: number;
  waitMs: number;
  endsAt: number;
};

export const MAX_EXACT = 7;

type Opts = {
  /** Cel mai devreme moment de început (ex. „de la 10:00”). */
  startAfter: number;
  /** Cât stă vizitatorul la un open house (ms). */
  openHouseVisitMs: number;
  /** Timp în plus între vizionări: parcare, scări, întârzieri (ms). */
  marginMs: number;
};

function schedule(order: number[], stops: Stop[], travel: number[][], o: Opts): Plan {
  const planned: PlannedStop[] = [];
  const skipped: string[] = [];
  let prev = -1;
  let free = o.startAfter;
  let travelMs = 0;
  let waitMs = 0;
  for (const i of order) {
    const t = prev < 0 ? 0 : travel[prev][i] + o.marginMs;
    const arrive = free + t;
    let pick: { start: number; end: number; c: Candidate } | null = null;
    for (const c of stops[i].candidates) {
      if (c.flexible) {
        const s = Math.max(arrive, c.start);
        const e = s + o.openHouseVisitMs;
        if (e <= c.end && (!pick || s < pick.start)) pick = { start: s, end: e, c };
      } else if (c.start >= arrive && (!pick || c.start < pick.start)) {
        pick = { start: c.start, end: c.end, c };
      }
    }
    if (!pick) {
      skipped.push(stops[i].id);
      continue;
    }
    if (prev >= 0) waitMs += pick.start - arrive;
    travelMs += prev < 0 ? 0 : travel[prev][i];
    planned.push({ id: stops[i].id, start: pick.start, end: pick.end, openHouseId: pick.c.openHouseId, travelMs: prev < 0 ? 0 : travel[prev][i] });
    prev = i;
    free = pick.end;
  }
  return { stops: planned, skipped, travelMs, waitMs, endsAt: planned.length ? planned[planned.length - 1].end : o.startAfter };
}

/** Mai bun = mai puține locuințe rămase pe dinafară, apoi mai puțin drum, apoi terminat mai devreme. */
export function better(a: Plan, b: Plan): boolean {
  if (a.skipped.length !== b.skipped.length) return a.skipped.length < b.skipped.length;
  // Drumul contează mai mult decât așteptarea (rotunjit la minut).
  const ta = Math.round(a.travelMs / 60_000);
  const tb = Math.round(b.travelMs / 60_000);
  if (ta !== tb) return ta < tb;
  if (a.endsAt !== b.endsAt) return a.endsAt < b.endsAt;
  return a.waitMs < b.waitMs;
}

function* permutations(n: number): Generator<number[]> {
  const a = Array.from({ length: n }, (_, i) => i);
  const c = new Array(n).fill(0);
  yield a.slice();
  let i = 0;
  while (i < n) {
    if (c[i] < i) {
      const j = i % 2 === 0 ? 0 : c[i];
      [a[j], a[i]] = [a[i], a[j]];
      yield a.slice();
      c[i]++;
      i = 0;
    } else {
      c[i] = 0;
      i++;
    }
  }
}

export function planRoute(stops: Stop[], travel: number[][], o: Opts): Plan {
  const n = stops.length;
  if (n === 0) return { stops: [], skipped: [], travelMs: 0, waitMs: 0, endsAt: o.startAfter };
  let best: Plan | null = null;
  if (n <= MAX_EXACT) {
    for (const order of permutations(n)) {
      const p = schedule(order, stops, travel, o);
      if (!best || better(p, best)) best = p;
    }
    return best!;
  }
  // Multe locuințe: pornim din fiecare și mergem mereu la cea mai apropiată.
  for (let s = 0; s < n; s++) {
    const order = [s];
    const left = new Set(Array.from({ length: n }, (_, i) => i).filter((i) => i !== s));
    while (left.size) {
      const last = order[order.length - 1];
      let nx = -1;
      for (const i of left) if (nx < 0 || travel[last][i] < travel[last][nx]) nx = i;
      order.push(nx);
      left.delete(nx);
    }
    const p = schedule(order, stops, travel, o);
    if (!best || better(p, best)) best = p;
  }
  return best!;
}

/** Distanța în linie dreaptă (metri). */
export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export type TravelMode = "masina" | "pe_jos";

/** Estimare fără serviciu de rutare: străzile ocolesc (×1,35), viteză medie de oraș. */
export function estimateTravelMs(a: { lat: number; lng: number }, b: { lat: number; lng: number }, mode: TravelMode): number {
  const d = haversine(a, b) * 1.35;
  if (d < 1) return 0;
  return mode === "pe_jos" ? (d / 4.8) * 3.6e3 : (d / 22) * 3.6e3 + 4 * 60_000;
}
