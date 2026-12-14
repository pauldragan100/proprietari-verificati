import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, isoWeekday, localDay, localMinutes, localToUtc, parseHm } from "./time";
import { generateSlots } from "./slots";
import { estimateTravelMs, planRoute, type Stop } from "./route-plan";

const H = 3_600_000;
const M = 60_000;

test("ora României: iarna UTC+2, vara UTC+3", () => {
  assert.equal(localToUtc("2026-12-15", 17 * 60).toISOString(), "2026-12-15T15:00:00.000Z");
  assert.equal(localToUtc("2026-07-15", 17 * 60).toISOString(), "2026-07-15T14:00:00.000Z");
  // Ziua schimbării orei (29 martie 2026, 03:00 → 04:00).
  assert.equal(localToUtc("2026-03-29", 10 * 60).toISOString(), "2026-03-29T07:00:00.000Z");
  assert.equal(localDay(new Date("2026-12-14T22:30:00Z")), "2026-12-15");
  assert.equal(localMinutes(new Date("2026-12-14T22:30:00Z")), 30);
});

test("zile și ore", () => {
  assert.equal(isoWeekday("2026-12-14"), 1); // luni
  assert.equal(isoWeekday("2026-12-20"), 7); // duminică
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(parseHm("9:30"), 570);
  assert.equal(parseHm("25:00"), null);
});

test("intervale libere: orele săptămânale minus ce e ocupat", () => {
  const now = new Date("2026-12-14T06:00:00Z").getTime(); // luni 08:00
  const slots = generateSlots({
    now,
    days: 2,
    hours: [{ weekday: 1, startMin: 17 * 60, endMin: 19 * 60 }, { weekday: 2, startMin: 10 * 60, endMin: 11 * 60 }],
    blocked: new Set(["2026-12-15"]),
    slotMinutes: 30,
    bufferMinutes: 0,
    minNoticeHours: 3,
    busy: [{ start: localToUtc("2026-12-14", 17 * 60 + 30).getTime(), end: localToUtc("2026-12-14", 18 * 60).getTime() }],
  });
  assert.deepEqual(
    slots.map((s) => new Date(s.start).toISOString()),
    ["2026-12-14T15:00:00.000Z", "2026-12-14T16:00:00.000Z", "2026-12-14T16:30:00.000Z"],
  );
});

test("preaviz minim și pauză între vizionări", () => {
  const now = localToUtc("2026-12-14", 16 * 60).getTime();
  const slots = generateSlots({
    now,
    days: 1,
    hours: [{ weekday: 1, startMin: 17 * 60, endMin: 20 * 60 }],
    blocked: new Set(),
    slotMinutes: 30,
    bufferMinutes: 15,
    minNoticeHours: 2,
    busy: [],
  });
  // Pasul e 45 de minute (17:00, 17:45, 18:30, 19:15); înainte de 18:00 e prea devreme (preaviz 2 ore).
  assert.deepEqual(slots.map((s) => localMinutes(s.start)), [18 * 60 + 30, 19 * 60 + 15]);
});

test("traseul: Unirii 55 → Unirii 63 → Decebal, nu înainte și înapoi", () => {
  const unirii55 = { lat: 44.4268, lng: 26.1025 };
  const unirii63 = { lat: 44.4262, lng: 26.1065 };
  const decebal = { lat: 44.4271, lng: 26.1265 };
  const pts = [decebal, unirii55, unirii63];
  const travel = pts.map((a) => pts.map((b) => estimateTravelMs(a, b, "masina")));
  const t0 = localToUtc("2026-12-19", 10 * 60).getTime();
  // Fiecare proprietar are ore libere din jumătate în jumătate de oră între 10 și 13.
  const free = Array.from({ length: 6 }, (_, k) => ({ start: t0 + k * 30 * M, end: t0 + k * 30 * M + 30 * M }));
  const stops: Stop[] = [
    { id: "decebal", candidates: free },
    { id: "unirii55", candidates: free },
    { id: "unirii63", candidates: free },
  ];
  const plan = planRoute(stops, travel, { startAfter: t0, openHouseVisitMs: 20 * M, marginMs: 5 * M });
  const order = plan.stops.map((s) => s.id);
  assert.equal(plan.skipped.length, 0);
  assert.ok(
    order.join() === "unirii55,unirii63,decebal" || order.join() === "decebal,unirii63,unirii55",
    `ordine: ${order.join()}`,
  );
  // Fără suprapuneri și cu timp de drum între vizionări.
  for (let i = 1; i < plan.stops.length; i++) assert.ok(plan.stops[i].start >= plan.stops[i - 1].end + plan.stops[i].travelMs);
});

test("traseul folosește open house-ul și sare peste ce nu încape", () => {
  const t0 = localToUtc("2026-12-19", 10 * 60).getTime();
  const p = [{ lat: 44.42, lng: 26.1 }, { lat: 44.43, lng: 26.11 }, { lat: 44.44, lng: 26.12 }];
  const travel = p.map((a) => p.map((b) => estimateTravelMs(a, b, "masina")));
  const stops: Stop[] = [
    { id: "a", candidates: [{ start: t0, end: t0 + 30 * M }] },
    { id: "oh", candidates: [{ start: t0 + H, end: t0 + 3 * H, flexible: true, openHouseId: "x" }] },
    { id: "imposibil", candidates: [{ start: t0 - H, end: t0 - H / 2 }] },
  ];
  const plan = planRoute(stops, travel, { startAfter: t0, openHouseVisitMs: 20 * M, marginMs: 5 * M });
  assert.deepEqual(plan.stops.map((s) => s.id), ["a", "oh"]);
  assert.deepEqual(plan.skipped, ["imposibil"]);
  assert.equal(plan.stops[1].openHouseId, "x");
  assert.equal(plan.stops[1].start, t0 + H);
});
