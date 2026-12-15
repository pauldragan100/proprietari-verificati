import sharp from "sharp";

export const PHOTO_MAX_PX = 2000;
export const THUMB_PX = 800;

export type ProcessedPhoto = { data: Buffer; thumb: Buffer; mime: "image/jpeg"; dhash: string };

/**
 * Re-encodează poza (PV-05, PV-28): orientare aplicată, fără EXIF/XMP/IPTC, maxim 2000 px, plus o variantă de 800 px
 * pentru liste și amprenta perceptuală dHash (PV-10), care rămâne aproape la fel după recomprimare sau redimensionare.
 */
export async function processPhoto(input: Buffer): Promise<ProcessedPhoto> {
  const base = sharp(input, { failOn: "error", limitInputPixels: 80_000_000 }).rotate();
  const data = await base.clone().resize(PHOTO_MAX_PX, PHOTO_MAX_PX, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  const thumb = await base.clone().resize(THUMB_PX, THUMB_PX, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78, mozjpeg: true }).toBuffer();
  return { data, thumb, mime: "image/jpeg", dhash: await dHash(data) };
}

/** dHash pe 64 de biți, ca șir de „0”/„1” (se salvează în Postgres ca bit(64)). */
export async function dHash(input: Buffer): Promise<string> {
  const px = await sharp(input).grayscale().resize(9, 8, { fit: "fill" }).raw().toBuffer();
  let bits = "";
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += px[y * 9 + x] > px[y * 9 + x + 1] ? "1" : "0";
  return bits;
}

export const hamming = (a: string, b: string) => [...a].reduce((n, c, i) => n + (c === b[i] ? 0 : 1), 0);
