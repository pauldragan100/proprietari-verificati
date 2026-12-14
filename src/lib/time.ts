// Ora României pentru vizionări. Toate orele din baza de date sunt timestamptz (UTC);
// orele proprietarului („luni 17:00–20:00”) sunt ore locale din Europe/Bucharest, cu ora de vară inclusă.
import { INTL_LOCALE, type Locale } from "./i18n";

export const TZ = "Europe/Bucharest";
export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

const partsFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function parts(ms: number) {
  const o: Record<string, number> = {};
  for (const p of partsFmt.formatToParts(new Date(ms))) if (p.type !== "literal") o[p.type] = Number(p.value);
  return o as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

/** Diferența (ms) dintre ora României și UTC la momentul dat (2 sau 3 ore). */
function offsetMs(ms: number): number {
  const p = parts(ms);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

/** Ziua „YYYY-MM-DD” + minute de la miezul nopții, în ora României → momentul UTC. */
export function localToUtc(day: string, minutes: number): Date {
  const [y, m, d] = day.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, minutes);
  let t = guess - offsetMs(guess);
  const o2 = offsetMs(t);
  if (guess - o2 !== t) t = guess - o2;
  return new Date(t);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Ziua din calendarul României în care cade momentul dat („YYYY-MM-DD”). */
export function localDay(d: Date | number): string {
  const p = parts(typeof d === "number" ? d : d.getTime());
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Minutele de la miezul nopții, în ora României. */
export function localMinutes(d: Date | number): number {
  const p = parts(typeof d === "number" ? d : d.getTime());
  return p.hour * 60 + p.minute;
}

/** 1 = luni … 7 = duminică. */
export function isoWeekday(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  const w = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
  return w === 0 ? 7 : w;
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n, 12));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** „17:30” → 1050. */
export function parseHm(v: unknown): number | null {
  const m = typeof v === "string" ? /^(\d{1,2}):(\d{2})$/.exec(v.trim()) : null;
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 24 || mi > 59 || (h === 24 && mi > 0)) return null;
  return h * 60 + mi;
}

export const hm = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

export function fmtTime(d: Date | number, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
}

/** „luni, 15 decembrie” / „Monday 15 December”. */
export function fmtDay(d: Date | number | string, locale: Locale): string {
  const date = typeof d === "string" ? localToUtc(d, 12 * 60) : d;
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(date);
}

export function fmtDayShort(d: Date | number | string, locale: Locale): string {
  const date = typeof d === "string" ? localToUtc(d, 12 * 60) : d;
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(date);
}

export function fmtDateTime(d: Date | number, locale: Locale): string {
  return `${fmtDay(d, locale)}, ${fmtTime(d, locale)}`;
}

export function weekdayName(w: number, locale: Locale): string {
  // 2024-01-01 a fost luni.
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, w, 12)));
}

/** Ziua de azi în România („YYYY-MM-DD”). */
export const todayLocal = () => localDay(Date.now());
