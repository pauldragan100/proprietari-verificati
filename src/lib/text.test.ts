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

import { contactSignals, paymentSignals } from "./text";

test("formulările negate nu mai sunt limbaj de agenție (PV-25)", () => {
  assert.deepEqual(agencySignals("Apartament 2 camere, fără comision"), []);
  assert.deepEqual(agencySignals("Nu sunt agenție, vând direct. Nu lucrez cu agenții."), []);
  assert.deepEqual(agencySignals("Zero comision"), []);
  assert.deepEqual(agencySignals("Comision 2% la semnare"), ["comision"]);
  assert.deepEqual(messageSignals("Bună, nu sunt agent, caut pentru mine, fără intermediari"), []);
});

test("paymentSignals prinde cererile de avans (PV-11)", () => {
  assert.ok(paymentSignals("Sunt în Anglia, trimiteți un avans de 300 euro prin Revolut").length >= 2);
  assert.ok(paymentSignals("Contul meu IBAN RO49AAAA1B31007593840000").includes("cont bancar"));
  assert.deepEqual(paymentSignals("Putem vedea apartamentul sâmbătă la 11?"), []);
});

test("contactSignals prinde telefoane, e-mailuri și linkuri", () => {
  assert.deepEqual(contactSignals("Sună-mă la 0722 123 456"), ["telefon"]);
  assert.ok(contactSignals("scrie-mi pe ion@exemplu.ro sau pe WhatsApp").includes("e-mail"));
  assert.ok(contactSignals("detalii pe www.site-fals.ro").includes("link"));
  assert.deepEqual(contactSignals("Etajul 3 din 8, 55 mp, an 2008"), []);
});
