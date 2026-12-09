import { test } from "node:test";
import assert from "node:assert/strict";
import { decideOwnership } from "./verification";

const base = {
  identityName: "Ion Popescu",
  identityApproved: true,
  cfNumber: "123456",
  isCoOwner: false,
  today: new Date("2026-12-09"),
  autoApprove: true,
};
const reading = {
  owners: ["POPESCU ION"],
  encumbrances: [],
  cfNumber: "123456",
  address: "Str. Exemplu 1, Sector 3",
  issuedOn: "2026-12-05",
  looksAuthentic: true,
};

test("fără citire AI => revizuire umană", () => {
  assert.equal(decideOwnership({ ...base, reading: null }).status, "manual_review");
});

test("totul se potrivește => aprobat automat", () => {
  assert.equal(decideOwnership({ ...base, reading }).status, "approved");
});

test("ipoteca nu blochează, dar e semnalată", () => {
  const d = decideOwnership({ ...base, reading: { ...reading, encumbrances: ["ipotecă BCR"] } });
  assert.equal(d.status, "approved");
  assert.ok(d.flags.includes("sarcini notate"));
});

test("nume diferit => revizuire umană, nu respingere", () => {
  const d = decideOwnership({ ...base, reading: { ...reading, owners: ["IONESCU MARIA"] } });
  assert.equal(d.status, "manual_review");
});

test("număr CF diferit => respins cu motiv", () => {
  const d = decideOwnership({ ...base, reading: { ...reading, cfNumber: "999" } });
  assert.equal(d.status, "rejected");
  assert.ok(d.reason);
});

test("extras vechi => revizuire umană", () => {
  const d = decideOwnership({ ...base, reading: { ...reading, issuedOn: "2026-10-01" } });
  assert.equal(d.status, "manual_review");
});

test("fără aprobare automată, și cazul perfect merge la om", () => {
  const d = decideOwnership({ ...base, autoApprove: false, reading });
  assert.equal(d.status, "manual_review");
  assert.ok(d.flags.includes("AI: totul se potrivește"));
});

test("fără aprobare automată, CF diferit nu respinge", () => {
  const d = decideOwnership({ ...base, autoApprove: false, reading: { ...reading, cfNumber: "999" } });
  assert.equal(d.status, "manual_review");
});
