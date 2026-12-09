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

import { messageSignals } from "./text";

test("messageSignals prinde agenții deghizați în cumpărători", () => {
  assert.ok(messageSignals("Bună ziua, am mai mulți clienți interesați de zonă").includes("clienți"));
  assert.ok(messageSignals("Vă propun o colaborare, preiau eu vânzarea").length >= 2);
  assert.deepEqual(messageSignals("Bună ziua, se poate vedea apartamentul sâmbătă? Prețul e negociabil?"), []);
});
