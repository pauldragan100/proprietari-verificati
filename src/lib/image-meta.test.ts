import { test } from "node:test";
import assert from "node:assert/strict";
import { stripImageMetadata } from "./image-meta";

const seg = (marker: number, payload: Buffer) => {
  const h = Buffer.from([0xff, marker, 0, 0]);
  h.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([h, payload]);
};

/** EXIF big-endian cu orientare 6 și un pointer GPS (tag 0x8825). */
function exifPayload(): Buffer {
  const t = Buffer.alloc(8 + 2 + 24 + 4);
  t.write("MM", 0, "latin1");
  t.writeUInt16BE(42, 2);
  t.writeUInt32BE(8, 4);
  t.writeUInt16BE(2, 8);
  t.writeUInt16BE(0x0112, 10);
  t.writeUInt16BE(3, 12);
  t.writeUInt32BE(1, 14);
  t.writeUInt16BE(6, 18);
  t.writeUInt16BE(0x8825, 22);
  t.writeUInt16BE(4, 24);
  t.writeUInt32BE(1, 26);
  t.writeUInt32BE(0x1234, 30);
  return Buffer.concat([Buffer.from("Exif\0\0", "latin1"), t, Buffer.from("GPS-SECRET-44.425N", "latin1")]);
}

test("JPEG: dispar EXIF, XMP și comentariile; rămân JFIF, orientarea și datele imaginii", () => {
  const jfif = seg(0xe0, Buffer.from("JFIF\0\x01\x01\0\0\x01\0\x01\0\0", "latin1"));
  const xmp = seg(0xe1, Buffer.from("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>GPS</x:xmpmeta>", "latin1"));
  const com = seg(0xfe, Buffer.from("Telefonul lui Ion", "latin1"));
  const scan = Buffer.from([0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9]);
  const input = Buffer.concat([Buffer.from([0xff, 0xd8]), jfif, seg(0xe1, exifPayload()), xmp, com, scan]);
  const out = stripImageMetadata(input, "image/jpeg");
  const s = out.toString("latin1");
  assert.ok(!s.includes("GPS"));
  assert.ok(!s.includes("Ion"));
  assert.ok(s.includes("JFIF"));
  assert.ok(out.subarray(out.length - scan.length).equals(scan));
  // orientarea 6 e păstrată într-un EXIF minim
  const exifAt = s.indexOf("Exif\0\0");
  assert.ok(exifAt > 0);
  assert.equal(out.readUInt16BE(exifAt + 6 + 10), 0x0112);
  assert.equal(out.readUInt16BE(exifAt + 6 + 18), 6);
});

test("JPEG fără metadate rămâne identic", () => {
  const input = Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe0, Buffer.from("JFIF\0", "latin1")), Buffer.from([0xff, 0xda, 0, 2, 9, 0xff, 0xd9])]);
  assert.ok(stripImageMetadata(input, "image/jpeg").equals(input));
});

test("PNG: dispar eXIf și textele", () => {
  const chunk = (type: string, data: Buffer) => {
    const h = Buffer.alloc(8);
    h.writeUInt32BE(data.length, 0);
    h.write(type, 4, "latin1");
    return Buffer.concat([h, data, Buffer.alloc(4)]);
  };
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const input = Buffer.concat([sig, chunk("IHDR", Buffer.alloc(13)), chunk("eXIf", Buffer.from("GPS")), chunk("tEXt", Buffer.from("Author\0Ion")), chunk("IDAT", Buffer.from([1, 2])), chunk("IEND", Buffer.alloc(0))]);
  const s = stripImageMetadata(input, "image/png").toString("latin1");
  assert.ok(!s.includes("GPS") && !s.includes("Ion"));
  assert.ok(s.includes("IHDR") && s.includes("IDAT") && s.includes("IEND"));
});

test("WebP: dispar EXIF și XMP, iar dimensiunea RIFF e corectă", () => {
  const chunk = (type: string, data: Buffer) => {
    const h = Buffer.alloc(8);
    h.write(type, 0, "latin1");
    h.writeUInt32LE(data.length, 4);
    return Buffer.concat([h, data, data.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]);
  };
  const vp8x = Buffer.alloc(10);
  vp8x[0] = 0x0c;
  const body = Buffer.concat([chunk("VP8X", vp8x), chunk("VP8 ", Buffer.alloc(10)), chunk("EXIF", Buffer.from("GPS-44N")), chunk("XMP ", Buffer.from("<xmp/>"))]);
  const head = Buffer.alloc(12);
  head.write("RIFF", 0, "latin1");
  head.writeUInt32LE(4 + body.length, 4);
  head.write("WEBP", 8, "latin1");
  const out = stripImageMetadata(Buffer.concat([head, body]), "image/webp");
  assert.ok(!out.toString("latin1").includes("GPS"));
  assert.equal(out.readUInt32LE(4), out.length - 8);
  assert.equal(out[20] & 0x0c, 0);
});
