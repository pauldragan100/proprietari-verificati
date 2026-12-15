import { test } from "node:test";
import assert from "node:assert/strict";
import { base32Encode, totpAt, verifyTotp } from "./totp";

// Vectorii de test din RFC 6238 (SHA-1, cheia „12345678901234567890”), ultimele 6 cifre.
const secret = base32Encode(Buffer.from("12345678901234567890"));
test("TOTP respectă RFC 6238", () => {
  assert.equal(totpAt(secret, 59_000), "287082");
  assert.equal(totpAt(secret, 1111111109_000), "081804");
  assert.equal(totpAt(secret, 2000000000_000), "279037");
});
test("TOTP acceptă ±30 s și respinge altceva", () => {
  const t = 1111111109_000;
  assert.ok(verifyTotp(secret, "081804", t));
  assert.ok(verifyTotp(secret, "081804", t + 30_000));
  assert.ok(!verifyTotp(secret, "081804", t + 120_000));
  assert.ok(!verifyTotp(secret, "abc", t));
});
