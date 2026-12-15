import { test } from "node:test";
import assert from "node:assert/strict";
import { safePath } from "./safe-path";

test("safePath păstrează căile interne", () => {
  assert.equal(safePath("/anunturi?q=1#x"), "/anunturi?q=1#x");
  assert.equal(safePath("/proprietar"), "/proprietar");
});

test("safePath respinge redirecturi externe", () => {
  for (const p of ["//evil.com", "/\\evil.com", "/\\/evil.com", "https://evil.com", "/\tevil", "evil.com", "", null, "/%0a//evil.com".replace("%0a", "\n")])
    assert.equal(safePath(p), "/");
});
