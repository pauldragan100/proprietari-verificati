import "server-only";
import { sql } from "./db";
import type { Translate } from "./i18n";
import { processPhoto, type ProcessedPhoto } from "./photos";
import { fileToBuffer, imageMime, MAX_PHOTO_BYTES } from "./files";

/** Citește și re-encodează pozele din formular (fără EXIF, max. 2000 px, amprentă dHash). */
export async function readPhotos(data: FormData, L: Translate, field = "photos"): Promise<{ photos: ProcessedPhoto[] } | { error: string }> {
  const photos: ProcessedPhoto[] = [];
  for (const f of data.getAll(field)) {
    const buf = await fileToBuffer(f);
    if (!buf) continue;
    if (buf.length > MAX_PHOTO_BYTES) return { error: L("O fotografie depășește 6 MB. Încearcă din nou: pozele se micșorează automat în browser.", "A photo is larger than 6 MB. Try again: photos are resized automatically in the browser.") };
    if (!imageMime(buf)) return { error: L("Fotografiile trebuie să fie JPG, PNG sau WebP.", "Photos must be JPG, PNG or WebP.") };
    try {
      photos.push(await processPhoto(buf));
    } catch {
      return { error: L("O fotografie nu a putut fi citită. Încearcă alt fișier.", "A photo could not be read. Try another file.") };
    }
  }
  return { photos };
}

/** Aceeași poză (chiar recomprimată sau micșorată) apare la alt cont? Distanță Hamming ≤ 8 pe dHash (PV-10). */
export async function photosSeenElsewhere(photos: { dhash: string }[], ownerId: string): Promise<string | null> {
  for (const p of photos) {
    const [hit] = await sql`
      select 1 from listing_photos ph join listings li on li.id = ph.listing_id
      where ph.dhash is not null and li.owner_id <> ${ownerId} and bit_count(ph.dhash # ${p.dhash}::bit(64)) <= 8 limit 1`;
    if (hit) return "poze aproape identice cu ale altui cont";
  }
  return null;
}
