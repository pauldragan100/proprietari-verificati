import { test } from "node:test";
import assert from "node:assert/strict";
import { agencySignals, namesMatch, normalizeName } from "./text";

test("normalizeName elimină diacriticele și semnele", () => {
  assert.equal(normalizeName("  Ștefănescu-Țîrcă, Ana-Maria "), "stefanescu tirca ana maria");
});

test("namesMatch: ordine diferită și diacritice", () => {
  assert.ok(namesMatch("Popescu Ion", "ION POPESCU"));
  assert.ok(namesMatch("Ana-Maria Ștefănescu", "STEFANESCU ANA MARIA"));
});

test("namesMatch: nume compus în extras, scurt în buletin", () => {
  assert.ok(namesMatch("Ion Popescu", "Popescu Ion Vasile"));
});

test("namesMatch: persoane diferite", () => {
  assert.ok(!namesMatch("Ion Popescu", "Ioana Popescu"));
  assert.ok(!namesMatch("Popescu", "Popescu Ion"));
});

test("agencySignals găsește limbajul de agenție", () => {
  assert.deepEqual(agencySignals("Apartament 2 camere, comision 0% cumpărător"), ["comision"]);
  assert.deepEqual(agencySignals("Vând direct, fără intermediari."), []);
  assert.ok(agencySignals("Vă așteptăm la birou, exclusivitate").includes("exclusivitate"));
});
