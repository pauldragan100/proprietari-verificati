import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { dHash, hamming, processPhoto } from "./photos";

async function sample(): Promise<Buffer> {
  // O imagine cu structură (gradient + dreptunghiuri), ca dHash să aibă ce prinde.
  const w = 1200, h = 900, raw = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3, box = (x > 300 && x < 700 && y > 200 && y < 500) ? 120 : 0;
    raw[i] = (x * 255) / w; raw[i + 1] = (y * 255) / h; raw[i + 2] = box;
  }
  return sharp(raw, { raw: { width: w, height: h, channels: 3 } })
    .withExif({ IFD0: { Make: "Telefon" }, IFD3: { GPSLatitude: "44/1 26/1 0/1", GPSLatitudeRef: "N" } })
    .jpeg({ quality: 95 }).toBuffer();
}

test("processPhoto elimină EXIF/GPS și redimensionează", async () => {
  const src = await sample();
  assert.ok((await sharp(src).metadata()).exif, "fixture-ul are EXIF");
  const p = await processPhoto(src);
  const meta = await sharp(p.data).metadata();
  assert.equal(meta.exif, undefined);
  assert.ok((meta.width ?? 0) <= 2000);
  assert.ok(((await sharp(p.thumb).metadata()).width ?? 0) <= 800);
});

test("dHash recunoaște aceeași poză recomprimată și micșorată (PV-10)", async () => {
  const src = await sample();
  const recompressed = await sharp(src).resize(700).jpeg({ quality: 40 }).toBuffer();
  const other = await sharp(src).flop().toBuffer();
  const a = await dHash(src), b = await dHash(recompressed), c = await dHash(other);
  assert.ok(hamming(a, b) <= 8, `distanța pentru aceeași poză: ${hamming(a, b)}`);
  assert.ok(hamming(a, c) > 8, `distanța pentru altă poză: ${hamming(a, c)}`);
});
