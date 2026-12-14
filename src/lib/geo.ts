// Poziții aproximative pe hartă. Nu folosim adresa exactă (rămâne privată):
// în București anunțul apare în zona sectorului, în rest în jurul reședinței de județ,
// decalat puțin în funcție de id, ca pinii să nu se suprapună.
import { BUCURESTI, COUNTIES } from "./ro-geo";

const SECTOR_CENTERS: Record<string, [number, number]> = {
  "Sector 1": [44.475, 26.075],
  "Sector 2": [44.452, 26.132],
  "Sector 3": [44.418, 26.148],
  "Sector 4": [44.392, 26.112],
  "Sector 5": [44.402, 26.06],
  "Sector 6": [44.432, 26.03],
};

export const BUCHAREST_CENTER: [number, number] = [44.436, 26.1];
export const ROMANIA_CENTER: [number, number] = [45.9, 24.97];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function approxPosition(id: string, county: string | null, sector: string | null): [number, number] {
  const inSector = (county ?? BUCURESTI) === BUCURESTI && sector && SECTOR_CENTERS[sector];
  const c = COUNTIES.find((x) => x.name === (county ?? BUCURESTI));
  const [lat, lng] = inSector ? SECTOR_CENTERS[sector!] : c ? [c.lat, c.lng] : BUCHAREST_CENTER;
  const spread = inSector || county === BUCURESTI ? 1 : 2.5;
  const h = hash(id);
  const dLat = ((h & 0xffff) / 0xffff - 0.5) * 0.024 * spread;
  const dLng = ((h >>> 16) / 0xffff - 0.5) * 0.034 * spread;
  return [lat + dLat, lng + dLng];
}
