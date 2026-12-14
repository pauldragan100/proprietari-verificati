// Poziții aproximative pe hartă. Nu folosim adresa exactă (rămâne privată):
// fiecare anunț apare în zona sectorului său, decalat puțin în funcție de id, ca pinii să nu se suprapună.

const CENTERS: Record<string, [number, number]> = {
  "Sector 1": [44.475, 26.075],
  "Sector 2": [44.452, 26.132],
  "Sector 3": [44.418, 26.148],
  "Sector 4": [44.392, 26.112],
  "Sector 5": [44.402, 26.06],
  "Sector 6": [44.432, 26.03],
  Ilfov: [44.53, 26.12],
};

export const BUCHAREST_CENTER: [number, number] = [44.436, 26.1];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function approxPosition(id: string, sector: string | null): [number, number] {
  const [lat, lng] = CENTERS[sector ?? ""] ?? BUCHAREST_CENTER;
  const h = hash(id);
  const dLat = ((h & 0xffff) / 0xffff - 0.5) * 0.024;
  const dLng = ((h >>> 16) / 0xffff - 0.5) * 0.034;
  return [lat + dLat, lng + dLng];
}
