import "server-only";
import { createHash } from "node:crypto";

export const MAX_PDF_BYTES = 10 * 1024 * 1024;
export const MAX_PHOTO_BYTES = 6 * 1024 * 1024;
export const MAX_PHOTOS = 12;

export function sha256(buf: Buffer) {
  return createHash("sha256").update(buf).digest("hex");
}

export function isPdf(buf: Buffer) {
  return buf.subarray(0, 5).toString("latin1") === "%PDF-";
}

/**
 * Elemente active într-un PDF (JavaScript, lansare de programe, fișiere atașate, formulare XFA): un extras
 * MyEterra nu le are, deci un PDF cu ele e refuzat înainte să ajungă la un administrator (PV-34).
 */
export function pdfActiveContent(buf: Buffer): string[] {
  const t = buf.toString("latin1");
  const found: string[] = [];
  if (/\/(JavaScript|JS)\b/.test(t)) found.push("JavaScript");
  if (/\/Launch\b/.test(t)) found.push("Launch");
  if (/\/EmbeddedFiles?\b/.test(t)) found.push("fișiere atașate");
  if (/\/XFA\b/.test(t)) found.push("XFA");
  if (/\/RichMedia\b/.test(t)) found.push("RichMedia");
  return found;
}

/** Tipul imaginii după primii octeți, nu după ce declară browserul. */
export function imageMime(buf: Buffer): string | null {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

export async function fileToBuffer(f: FormDataEntryValue | null): Promise<Buffer | null> {
  if (!f || typeof f === "string" || f.size === 0) return null;
  return Buffer.from(await f.arrayBuffer());
}
