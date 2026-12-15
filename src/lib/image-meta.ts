// Șterge metadatele din fotografii (EXIF cu coordonate GPS, XMP, IPTC, comentarii) fără să recomprime imaginea.
// Pozele de pe telefon au de obicei poziția GPS exactă a locuinței: nu are voie să ajungă public.
// Funcții pure (fără server), ușor de testat.

const EXIF_HEADER = Buffer.from("Exif\0\0", "latin1");

/** Orientarea (1–8) din blocul EXIF, ca poza să nu apară rotită după ce ștergem restul. */
function exifOrientation(app1: Buffer): number | null {
  if (!app1.subarray(0, 6).equals(EXIF_HEADER)) return null;
  const t = app1.subarray(6);
  if (t.length < 8) return null;
  const le = t.toString("latin1", 0, 2) === "II";
  const u16 = (o: number) => (le ? t.readUInt16LE(o) : t.readUInt16BE(o));
  const u32 = (o: number) => (le ? t.readUInt32LE(o) : t.readUInt32BE(o));
  try {
    const ifd = u32(4);
    const n = u16(ifd);
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12;
      if (u16(e) === 0x0112) {
        const v = u16(e + 8);
        return v >= 1 && v <= 8 ? v : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/** Un bloc APP1 EXIF minim, doar cu orientarea. */
function orientationOnlyApp1(orientation: number): Buffer {
  const tiff = Buffer.alloc(8 + 2 + 12 + 4);
  tiff.write("MM", 0, "latin1");
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(8, 4);
  tiff.writeUInt16BE(1, 8);
  tiff.writeUInt16BE(0x0112, 10);
  tiff.writeUInt16BE(3, 12);
  tiff.writeUInt32BE(1, 14);
  tiff.writeUInt16BE(orientation, 18);
  tiff.writeUInt32BE(0, 22);
  const body = Buffer.concat([EXIF_HEADER, tiff]);
  const head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
}

function stripJpeg(buf: Buffer): Buffer {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return buf;
  const out: Buffer[] = [buf.subarray(0, 2)];
  let orientation: number | null = null;
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) return buf; // structură neașteptată: nu riscăm să stricăm poza
    const marker = buf[i + 1];
    if (marker === 0xff) {
      i++;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) {
      // Începutul datelor imaginii: restul fișierului rămâne neatins.
      if (orientation && orientation !== 1) out.push(orientationOnlyApp1(orientation));
      out.push(buf.subarray(i));
      return Buffer.concat(out);
    }
    const len = buf.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > buf.length) return buf;
    const seg = buf.subarray(i, i + 2 + len);
    const payload = seg.subarray(4);
    // APP1 (EXIF / XMP), APP13 (IPTC / Photoshop), COM (comentarii) dispar; restul (JFIF, ICC, Adobe, tabele) rămâne.
    if (marker === 0xe1) orientation ??= exifOrientation(payload);
    else if (marker !== 0xed && marker !== 0xfe) out.push(seg);
    i += 2 + len;
  }
  return buf;
}

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_DROP = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);

function stripPng(buf: Buffer): Buffer {
  if (!buf.subarray(0, 8).equals(PNG_SIG)) return buf;
  const out: Buffer[] = [PNG_SIG];
  let i = 8;
  while (i + 12 <= buf.length) {
    const len = buf.readUInt32BE(i);
    const type = buf.toString("latin1", i + 4, i + 8);
    const end = i + 12 + len;
    if (end > buf.length) return buf;
    if (!PNG_DROP.has(type)) out.push(buf.subarray(i, end));
    i = end;
    if (type === "IEND") return Buffer.concat(out);
  }
  return buf;
}

function stripWebp(buf: Buffer): Buffer {
  if (buf.toString("latin1", 0, 4) !== "RIFF" || buf.toString("latin1", 8, 12) !== "WEBP") return buf;
  const chunks: Buffer[] = [];
  let i = 12;
  while (i + 8 <= buf.length) {
    const type = buf.toString("latin1", i, i + 4);
    const size = buf.readUInt32LE(i + 4);
    const end = i + 8 + size + (size % 2);
    if (i + 8 + size > buf.length) return buf;
    if (type !== "EXIF" && type !== "XMP ") {
      const c = Buffer.from(buf.subarray(i, Math.min(end, buf.length)));
      // VP8X are biți care anunță EXIF (0x08) și XMP (0x04): îi stingem.
      if (type === "VP8X" && c.length > 8) c[8] &= ~0x0c;
      chunks.push(c);
    }
    i = end;
  }
  const body = Buffer.concat(chunks);
  const head = Buffer.alloc(12);
  head.write("RIFF", 0, "latin1");
  head.writeUInt32LE(4 + body.length, 4);
  head.write("WEBP", 8, "latin1");
  return Buffer.concat([head, body]);
}

/** Aceeași imagine, fără metadate. Dacă structura nu e cea așteptată, întoarce fișierul neschimbat. */
export function stripImageMetadata(buf: Buffer, mime: string): Buffer {
  try {
    if (mime === "image/jpeg") return stripJpeg(buf);
    if (mime === "image/png") return stripPng(buf);
    if (mime === "image/webp") return stripWebp(buf);
  } catch {
    return buf;
  }
  return buf;
}
