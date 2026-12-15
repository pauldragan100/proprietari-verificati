"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/db";
import { audit, requireUser } from "@/lib/auth";
import { after } from "next/server";
import { runOwnershipCheck } from "@/lib/checks";
import { MAX_ACTIVE_LISTINGS, PRICE_LIMITS } from "@/lib/text";
import { reviewReason, textFlags } from "@/lib/listing-review";
import { BUCURESTI, isCounty, isSector } from "@/lib/ro-geo";
import { getL } from "@/lib/locale";
import type { Translate } from "@/lib/i18n";
import { notifyAlerts } from "@/lib/alerts";
import { canPublishFor, cfKey, latestIdentity } from "@/lib/owner";
import { processPhoto, type ProcessedPhoto } from "@/lib/photos";
import { fileToBuffer, imageMime, isPdf, pdfActiveContent, MAX_PDF_BYTES, MAX_PHOTO_BYTES, MAX_PHOTOS, sha256 } from "@/lib/files";
import type { FormState } from "@/components/form";

/* ---------- Identitate (etapa 1: confirmare manuală; etapa 2: Veriff) ---------- */

export async function submitIdentity(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser(["owner", "admin"]);
  const L = await getL();
  const name = String(data.get("idName") ?? "").trim().slice(0, 120);
  const callPref = String(data.get("callPref") ?? "").trim().slice(0, 200) || null;
  if (name.length < 3) return { error: L("Scrie numele exact ca în buletin.", "Write your name exactly as on your ID.") };
  if (data.get("consent") !== "on") return { error: L("Avem nevoie de acordul tău pentru verificarea identității.", "We need your consent to verify your identity.") };
  const current = await latestIdentity(user.id);
  if (current?.status === "approved") return { ok: L("Identitatea ta e deja verificată.", "Your identity is already verified.") };
  if (current?.status === "pending") {
    await sql`update identity_checks set verified_name = ${name}, call_pref = ${callPref} where id = ${current.id}`;
  } else {
    await sql`insert into identity_checks (user_id, provider, status, verified_name, call_pref)
              values (${user.id}, 'manual', 'pending', ${name}, ${callPref})`;
  }
  await audit(user.id, "identitate.trimisa", user.id);
  revalidatePath("/proprietar");
  redirect("/proprietar");
}

/* ---------- Proprietate + extras CF ---------- */

const propertySchema = (L: Translate) =>
  z.object({
    kind: z.enum(["apartament", "casa"]),
    address: z.string().trim().min(8, L("Scrie adresa completă (stradă, număr, bloc, apartament).", "Write the full address (street, number, block, flat).")),
    county: z.string().refine(isCounty, L("Alege județul.", "Choose the county.")),
    sector: z.string().optional(),
    locality: z.string().trim().max(80).optional(),
    cfNumber: z
      .string()
      .trim()
      .regex(/^\d{3,9}(-C\d+(-U\d+)?)?$/i, L("Numărul cărții funciare are forma 123456 sau 123456-C1-U5.", "The land register number looks like 123456 or 123456-C1-U5.")),
    cfUat: z.string().trim().optional(),
    isCoOwner: z.enum(["da", "nu"]),
    coOwnerNames: z.string().trim().optional(),
  });

export async function submitProperty(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser(["owner", "admin"]);
  const L = await getL();
  const parsed = propertySchema(L).safeParse(Object.fromEntries([...data.entries()].filter(([, v]) => typeof v === "string")));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const p = parsed.data;
  const inBucharest = p.county === BUCURESTI;
  if (inBucharest && !isSector(p.sector)) return { error: L("Alege sectorul.", "Choose the sector.") };
  if (!inBucharest && (!p.locality || p.locality.length < 2)) return { error: L("Scrie localitatea.", "Write the town or village.") };
  const sector = inBucharest ? p.sector! : null;
  const locality = inBucharest ? BUCURESTI : p.locality!;
  const coOwner = p.isCoOwner === "da";
  if (coOwner && !p.coOwnerNames) return { error: L("Scrie numele celorlalți coproprietari.", "Write the names of the other co-owners.") };
  if (coOwner && data.get("coOwnersConsent") !== "on") return { error: L("Confirmă că ceilalți coproprietari sunt de acord cu vânzarea sau închirierea.", "Confirm that the other co-owners agree to the sale or rental.") };
  if (data.get("noAgencyContract") !== "on")
    return { error: L("Poți publica doar dacă nu ai semnat contract de intermediere pentru această locuință.", "You can only publish if you have not signed an agency contract for this home.") };

  const pdf = await fileToBuffer(data.get("extract"));
  if (!pdf) return { error: L("Încarcă extrasul de carte funciară (PDF din MyEterra).", "Upload the land register extract (PDF from MyEterra).") };
  if (pdf.length > MAX_PDF_BYTES) return { error: L("Fișierul e prea mare (maxim 10 MB).", "The file is too large (10 MB max).") };
  if (!isPdf(pdf)) return { error: L("Extrasul trebuie să fie fișierul PDF descărcat din MyEterra.", "The extract must be the PDF downloaded from MyEterra.") };
  if (pdfActiveContent(pdf).length)
    return { error: L("PDF-ul conține elemente active (scripturi sau fișiere atașate). Încarcă fișierul original din MyEterra.", "The PDF contains active content (scripts or attachments). Upload the original file from MyEterra.") };
  const file = data.get("extract") as File;

  // Aceeași locuință de două ori la același cont înseamnă anunțuri duplicate (PV-06).
  const [again] = await sql`
    select 1 from properties p
    where p.owner_id = ${user.id} and upper(regexp_replace(p.cf_number, '\\s', '', 'g')) = ${cfKey(p.cfNumber)} and p.county = ${p.county}
      and coalesce((select status from ownership_checks x where x.property_id = p.id order by x.created_at desc limit 1), '') <> 'rejected'`;
  if (again) return { error: L("Ai adăugat deja această locuință (același număr de carte funciară).", "You have already added this home (same land register number).") };

  const [{ count }] = await sql<{ count: number }[]>`select count(*)::int as count from properties where owner_id = ${user.id}`;
  if (count >= 5) return { error: L("Ai atins limita de proprietăți pentru un cont. Scrie-ne dacă ai nevoie de mai multe.", "You have reached the limit of homes per account. Write to us if you need more.") };

  const checkId = await sql.begin(async (tx) => {
    const [prop] = await tx<{ id: string }[]>`
      insert into properties (owner_id, kind, address, county, locality, sector, cf_number, cf_uat)
      values (${user.id}, ${p.kind}, ${p.address}, ${p.county}, ${locality}, ${sector}, ${p.cfNumber}, ${p.cfUat || null})
      returning id`;
    const [check] = await tx<{ id: string }[]>`
      insert into ownership_checks (property_id, user_id, is_co_owner, co_owner_names, co_owners_consent, no_agency_contract, document_sha256)
      values (${prop.id}, ${user.id}, ${coOwner}, ${p.coOwnerNames || null}, ${coOwner}, true, ${sha256(pdf)})
      returning id`;
    await tx`insert into documents (ownership_check_id, filename, mime, size_bytes, sha256, data)
             values (${check.id}, ${file.name.slice(0, 200)}, 'application/pdf', ${pdf.length}, ${sha256(pdf)}, ${pdf})`;
    return check.id;
  });

  await audit(user.id, "proprietate.trimisa", checkId);
  // Citirea AI durează câteva zeci de secunde: rulează după răspuns, ca proprietarul să nu aștepte.
  after(() => runOwnershipCheck(checkId));

  revalidatePath("/proprietar");
  redirect("/proprietar?trimis=1");
}

/* ---------- Anunțuri ---------- */

const listingSchema = (L: Translate) =>
  z.object({
    propertyId: z.uuid(),
    title: z
      .string()
      .trim()
      .min(10, L("Titlul are minim 10 caractere.", "The title needs at least 10 characters."))
      .max(100, L("Titlul are maxim 100 de caractere.", "The title can have at most 100 characters.")),
    description: z.string().trim().min(80, L("Descrierea are minim 80 de caractere.", "The description needs at least 80 characters.")).max(5000),
    mode: z.enum(["vanzare", "inchiriere"]).default("vanzare"),
    priceEur: z.coerce.number().int(L("Prețul e un număr întreg.", "The price must be a whole number.")).positive(L("Scrie prețul.", "Enter the price.")),
    rooms: z.coerce.number().int().min(1, L("Scrie numărul de camere.", "Enter the number of rooms.")).max(10),
    areaM2: z.coerce.number().min(10, L("Suprafața pare prea mică.", "The floor area looks too small.")).max(2000),
    floor: z.string().trim().max(30).optional(),
    yearBuilt: z.union([z.literal(""), z.coerce.number().int().min(1850).max(2030)]).optional(),
  });

/** Citește și re-encodează pozele din formular (fără EXIF, max. 2000 px, amprentă dHash). */
async function readPhotos(data: FormData, L: Translate): Promise<{ photos: ProcessedPhoto[] } | { error: string }> {
  const photos: ProcessedPhoto[] = [];
  for (const f of data.getAll("photos")) {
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
async function photosSeenElsewhere(photos: ProcessedPhoto[], ownerId: string): Promise<string | null> {
  for (const p of photos) {
    const [hit] = await sql`
      select 1 from listing_photos ph join listings li on li.id = ph.listing_id
      where ph.dhash is not null and li.owner_id <> ${ownerId} and bit_count(ph.dhash # ${p.dhash}::bit(64)) <= 8 limit 1`;
    if (hit) return "poze aproape identice cu ale altui cont";
  }
  return null;
}

export async function createListing(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser(["owner", "admin"]);
  const L = await getL();
  const parsed = listingSchema(L).safeParse(Object.fromEntries([...data.entries()].filter(([, v]) => typeof v === "string")));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const l = parsed.data;
  const lim = PRICE_LIMITS[l.mode];
  if (l.priceEur < lim.min) return { error: l.mode === "inchiriere" ? L("Chiria pare prea mică.", "The rent looks too low.") : L("Prețul pare prea mic.", "The price looks too low.") };
  if (l.priceEur > lim.max) return {
      error: l.mode === "inchiriere" ? L("Chiria pare prea mare (în euro pe lună).", "The rent looks too high (euro per month).") : L("Prețul pare prea mare.", "The price looks too high."),
    };

  const allowed = await canPublishFor(user.id, l.propertyId);
  if (!allowed.ok) return { error: allowed.why === "identity" ? L("Identitatea ta nu e încă verificată.", "Your identity is not verified yet.") : L("Proprietatea nu e încă verificată.", "The property is not verified yet.") };

  // Formulările suspecte nu mai blochează: anunțul ajunge la un om înainte de publicare (PV-25, PV-09).
  const textSignals = textFlags(l.title, l.description);

  const read = await readPhotos(data, L);
  if ("error" in read) return read;
  const photos = read.photos;
  if (photos.length < 3) return { error: L("Adaugă cel puțin 3 fotografii.", "Add at least 3 photos.") };
  if (photos.length > MAX_PHOTOS) return { error: L(`Maxim ${MAX_PHOTOS} fotografii.`, `At most ${MAX_PHOTOS} photos.`) };

  const hashes = photos.map((p) => sha256(p.data));
  const dup = await photosSeenElsewhere(photos, user.id);
  const flags = [...textSignals, ...(dup ? [dup] : [])];

  const id = await sql.begin(async (tx) => {
    const [row] = await tx<{ id: string }[]>`
      insert into listings (property_id, owner_id, title, description, mode, price_eur, rooms, area_m2, floor, year_built, flags)
      values (${l.propertyId}, ${user.id}, ${l.title}, ${l.description}, ${l.mode}, ${l.priceEur}, ${l.rooms}, ${l.areaM2},
              ${l.floor || null}, ${l.yearBuilt === "" || l.yearBuilt === undefined ? null : l.yearBuilt}, ${flags})
      returning id`;
    for (const [i, p] of photos.entries()) {
      await tx`insert into listing_photos (listing_id, position, mime, sha256, data, thumb, dhash, processed_at)
               values (${row.id}, ${i}, ${p.mime}, ${hashes[i]}, ${p.data}, ${p.thumb}, ${p.dhash}::bit(64), now())`;
    }
    await tx`insert into listing_price_history (listing_id, price_eur) values (${row.id}, ${l.priceEur})`;
    return row.id;
  });
  await audit(user.id, "anunt.creat", id, { flags });
  revalidatePath("/proprietar");
  redirect(`/proprietar?anunt=${id}`);
}

export async function setListingStatus(data: FormData) {
  const user = await requireUser(["owner", "admin"]);
  const id = String(data.get("id"));
  const status = String(data.get("status"));
  if (!["published", "paused", "removed"].includes(status)) return;

  const [l] = await sql<{ propertyId: string; flags: string[]; publishedAt: Date | null }[]>`
    select property_id, flags, published_at from listings where id = ${id} and owner_id = ${user.id}`;
  if (!l) return;
  if (status === "published") {
    if (!(await canPublishFor(user.id, l.propertyId)).ok) redirect("/proprietar?eroare=verificare");
    const [{ active }] = await sql<{ active: number }[]>`
      select count(*)::int as active from listings where owner_id = ${user.id} and status in ('published', 'pending_review') and id <> ${id}`;
    if (active >= MAX_ACTIVE_LISTINGS) redirect("/proprietar?eroare=limita");
    // Un singur anunț activ pe aceeași locuință și același mod (PV-06).
    const [twin] = await sql`
      select 1 from listings where property_id = ${l.propertyId} and mode = (select mode from listings where id = ${id})
        and status in ('published', 'pending_review') and id <> ${id}`;
    if (twin) redirect("/proprietar?eroare=dublura");
    // Primul anunț al contului, anunțurile semnalate și prețurile anormale așteaptă aprobarea unui om (PV-09).
    const why = await reviewReason(id, user.id);
    if (why) {
      await sql`update listings set status = 'pending_review', review_reason = ${why}, updated_at = now() where id = ${id} and owner_id = ${user.id}`;
      await audit(user.id, "anunt.trimis_la_aprobare", id, { motiv: why });
      revalidatePath("/proprietar");
      return;
    }
  }
  await sql`
    update listings set status = ${status}, updated_at = now(),
      published_at = case when ${status} = 'published' then coalesce(published_at, now()) else published_at end
    where id = ${id} and owner_id = ${user.id}`;
  await audit(user.id, `anunt.${status}`, id);
  // Prima publicare: anunțăm pe e-mail cumpărătorii cu alerte potrivite (după răspuns, ca să nu aștepte proprietarul).
  if (status === "published" && !l.publishedAt) after(() => notifyAlerts(id));
  revalidatePath("/proprietar");
  revalidatePath("/anunturi");
}

/**
 * Modificarea unui anunț existent (PV-13): text, preț, poze. Prețul nou intră în istoric (vizibil cumpărătorilor);
 * pozele noi, semnalele din text sau o scădere mare de preț trimit anunțul publicat din nou la aprobare (PV-09).
 */
export async function updateListing(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser(["owner", "admin"]);
  const L = await getL();
  const id = String(data.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(id)) return { error: L("Anunț inexistent.", "Listing not found.") };
  const [cur] = await sql<{ propertyId: string; mode: "vanzare" | "inchiriere"; priceEur: number; status: string }[]>`
    select property_id, mode, price_eur, status from listings where id = ${id} and owner_id = ${user.id} and status <> 'removed'`;
  if (!cur) return { error: L("Anunț inexistent.", "Listing not found.") };
  const fields = Object.fromEntries([...data.entries()].filter(([, v]) => typeof v === "string"));
  const parsed = listingSchema(L).safeParse({ ...fields, propertyId: cur.propertyId, mode: cur.mode });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const l = parsed.data;
  const lim = PRICE_LIMITS[cur.mode];
  if (l.priceEur < lim.min || l.priceEur > lim.max) return { error: L("Prețul nu pare corect.", "The price does not look right.") };

  const existing = await sql<{ id: string }[]>`select id from listing_photos where listing_id = ${id} order by position`;
  const remove = new Set(data.getAll("removePhoto").map(String).filter((p) => existing.some((e) => e.id === p)));
  const read = await readPhotos(data, L);
  if ("error" in read) return read;
  const added = read.photos;
  const total = existing.length - remove.size + added.length;
  if (total < 3) return { error: L("Anunțul trebuie să aibă cel puțin 3 fotografii.", "The listing needs at least 3 photos.") };
  if (total > MAX_PHOTOS) return { error: L(`Maxim ${MAX_PHOTOS} fotografii.`, `At most ${MAX_PHOTOS} photos.`) };

  const flags = textFlags(l.title, l.description);
  const dup = added.length ? await photosSeenElsewhere(added, user.id) : null;
  if (dup) flags.push(dup);
  const bigDrop = l.priceEur < cur.priceEur * 0.7;
  const recheck = cur.status === "published" && (flags.length > 0 || added.length > 0 || bigDrop);
  const cover = String(data.get("cover") ?? "");

  await sql.begin(async (tx) => {
    await tx`
      update listings set title = ${l.title}, description = ${l.description}, price_eur = ${l.priceEur}, rooms = ${l.rooms},
        area_m2 = ${l.areaM2}, floor = ${l.floor || null}, year_built = ${l.yearBuilt === "" || l.yearBuilt === undefined ? null : l.yearBuilt},
        flags = ${flags}, updated_at = now(),
        status = case when ${recheck} then 'pending_review' else status end,
        review_reason = case when ${recheck} then ${`modificat după publicare: ${[added.length ? "poze noi" : null, bigDrop ? "preț scăzut cu peste 30%" : null, ...flags].filter(Boolean).join("; ")}`} else review_reason end
      where id = ${id}`;
    if (l.priceEur !== cur.priceEur) await tx`insert into listing_price_history (listing_id, price_eur) values (${id}, ${l.priceEur})`;
    if (remove.size) await tx`delete from listing_photos where listing_id = ${id} and id = any(${[...remove]})`;
    const [{ maxPos }] = await tx<{ maxPos: number }[]>`select coalesce(max(position), -1)::int as max_pos from listing_photos where listing_id = ${id}`;
    for (const [i, p] of added.entries()) {
      await tx`insert into listing_photos (listing_id, position, mime, sha256, data, thumb, dhash, processed_at)
               values (${id}, ${maxPos + 1 + i}, ${p.mime}, ${sha256(p.data)}, ${p.data}, ${p.thumb}, ${p.dhash}::bit(64), now())`;
    }
    if (/^[0-9a-f-]{36}$/.test(cover) && !remove.has(cover))
      await tx`update listing_photos set position = case when id = ${cover} then -1 else position end where listing_id = ${id}`;
  });
  await audit(user.id, "anunt.modificat", id, { pret: l.priceEur !== cur.priceEur ? [cur.priceEur, l.priceEur] : undefined, pozeNoi: added.length, pozeSterse: remove.size, reverificare: recheck });
  revalidatePath("/proprietar");
  revalidatePath(`/anunturi/${id}`);
  return {
    ok: recheck
      ? L("Am salvat modificările. Un coleg verifică anunțul înainte să reapară (de obicei în 24 de ore).", "Changes saved. A colleague checks the listing before it reappears (usually within 24 hours).")
      : L("Am salvat modificările.", "Changes saved."),
  };
}
