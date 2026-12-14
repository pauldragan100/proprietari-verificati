// Intervalele libere pentru vizionări: orele săptămânale ale proprietarului, minus zilele blocate,
// minus ce e deja ocupat (alte vizionări ale proprietarului, open house-uri, programările vizitatorului).
import { addDays, isoWeekday, localDay, localToUtc, MIN, HOUR } from "./time";

export type Interval = { start: number; end: number };
export type HoursRule = { weekday: number; startMin: number; endMin: number };

export type SlotOptions = {
  now: number;
  days: number;
  hours: HoursRule[];
  blocked: Set<string>;
  slotMinutes: number;
  bufferMinutes: number;
  minNoticeHours: number;
  busy: Interval[];
};

export const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end;

export function generateSlots(o: SlotOptions): Interval[] {
  const out: Interval[] = [];
  const earliest = o.now + o.minNoticeHours * HOUR;
  const step = (o.slotMinutes + o.bufferMinutes) * MIN;
  const len = o.slotMinutes * MIN;
  const pad = o.bufferMinutes * MIN;
  const first = localDay(o.now);
  for (let i = 0; i < o.days; i++) {
    const day = addDays(first, i);
    if (o.blocked.has(day)) continue;
    const w = isoWeekday(day);
    const rules = o.hours.filter((h) => h.weekday === w).sort((a, b) => a.startMin - b.startMin);
    for (const r of rules) {
      const winStart = localToUtc(day, r.startMin).getTime();
      const winEnd = localToUtc(day, r.endMin).getTime();
      for (let s = winStart; s + len <= winEnd; s += step) {
        if (s < earliest) continue;
        const slot = { start: s, end: s + len };
        // Pauza dintre vizionări se aplică și față de programările existente.
        const padded = { start: s - pad, end: s + len + pad };
        if (o.busy.some((b) => overlaps(padded, b))) continue;
        if (out.some((x) => x.start === s)) continue;
        out.push(slot);
      }
    }
  }
  return out.sort((a, b) => a.start - b.start);
}
