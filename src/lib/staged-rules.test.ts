import { test } from "node:test";
import assert from "node:assert/strict";
import { inviteMessage, stagedExpireDays, stagedProblems, type StagedDraft } from "./staged-rules";

const ok: StagedDraft = {
  ownerName: "Ion Popescu", ownerPhone: "0722123456", ownerEmail: null, consentOn: "2026-12-15", consentMethod: "telefon",
  county: "București", locality: "București", sector: "Sector 1", address: "Str. Exemplu nr. 10, ap. 4", cfNumber: null,
  mode: "inchiriere", title: "Apartament 2 camere Universitate", description: "x".repeat(90), priceEur: 750, rooms: 2, areaM2: 58,
};
const now = new Date("2026-12-15T12:00:00Z");

test("anunț complet: nimic de completat", () => {
  assert.deepEqual(stagedProblems(ok, 5, now), []);
});

test("fără acord, fără poze, preț greșit", () => {
  const p = stagedProblems({ ...ok, consentMethod: null, ownerPhone: null, priceEur: 20 }, 2, now);
  assert.ok(p.includes("cum și-a dat acordul proprietarul"));
  assert.ok(p.includes("telefonul sau e-mailul proprietarului"));
  assert.ok(p.includes("chiria lunară în euro"));
  assert.ok(p.includes("cel puțin 3 fotografii"));
});

test("acord vechi sau în viitor", () => {
  assert.ok(stagedProblems({ ...ok, consentOn: "2026-09-01" }, 5, now).some((x) => x.startsWith("acordul e mai vechi")));
  assert.ok(stagedProblems({ ...ok, consentOn: "2027-01-10" }, 5, now).includes("data acordului e în viitor"));
});

test("București cere sector, restul localitate", () => {
  assert.ok(stagedProblems({ ...ok, sector: null }, 5, now).includes("sectorul"));
  assert.ok(stagedProblems({ ...ok, county: "Cluj", locality: null }, 5, now).includes("localitatea"));
});

test("expirarea: oprită implicit (decizia din 15 dec 2026)", () => {
  assert.equal(stagedExpireDays(undefined), null);
  assert.equal(stagedExpireDays("0"), null);
  assert.equal(stagedExpireDays("30"), 30);
});

test("mesajul pentru proprietar conține linkul", () => {
  const m = inviteMessage("Ion Popescu", "https://site/revendica/abc");
  assert.ok(m.startsWith("Bună, Ion!"));
  assert.ok(m.includes("https://site/revendica/abc"));
});
