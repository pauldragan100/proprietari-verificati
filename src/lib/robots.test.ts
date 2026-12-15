import { test } from "node:test";
import assert from "node:assert/strict";
import { robotsAllows } from "./robots";

const txt = `User-agent: *
Disallow: /cont/
Disallow: /*?filtru=
Allow: /cont/public

User-agent: BotRau
Disallow: /`;

test("robots.txt", () => {
  assert.equal(robotsAllows(txt, "ProprietariVerificati/1.0", "/oferta/apartament-1"), true);
  assert.equal(robotsAllows(txt, "ProprietariVerificati/1.0", "/cont/setari"), false);
  assert.equal(robotsAllows(txt, "ProprietariVerificati/1.0", "/cont/public/x"), true);
  assert.equal(robotsAllows(txt, "ProprietariVerificati/1.0", "/lista?filtru=2"), false);
  assert.equal(robotsAllows(txt, "BotRau/2", "/oferta/1"), false);
  assert.equal(robotsAllows("", "x", "/"), true);
});
