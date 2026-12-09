"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/db";
import { audit, requireUser } from "@/lib/auth";
import { readLandRegistryExtract } from "@/lib/ai";
import { decideOwnership } from "@/lib/verification";
import { agencySignals, MAX_ACTIVE_LISTINGS, SECTORS } from "@/lib/text";
import { canPublishFor, latestIdentity } from "@/lib/owner";
import { fileToBuffer, imageMime, isPdf, MAX_PDF_BYTES, MAX_PHOTO_BYTES, MAX_PHOTOS, sha256 } from "@/lib/files";
import type { FormState } from "@/components/form";

/* ---------- Identitate (etapa 1: confirmare manuală; etapa 2: Veriff) ---------- */

export async function submitIdentity(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser(["owner", "admin"]);
  const name = String(data.get("idName") ?? "").trim();
  if (name.length < 3) return { error: "Scrie numele exact ca în buletin." };
  if (data.get("consent") !== "on") return { error: "Avem nevoie de acordul tău pentru verificarea identității." };
  const current = await latestIdentity(user.id);
  if (current?.status === "approved") return { ok: "Identitatea ta e deja verificată." };
  if (current?.status === "pending") {
    await sql`update identity_checks set verified_name = ${name} where id = ${current.id}`;
  } else {
    await sql`insert into identity_checks (user_id, provider, status, verified_name)
              values (${user.id}, 'manual', 'pending', ${name})`;
  }
  await audit(user.id, "identitate.trimisa", user.id);
  revalidatePath("/proprietar");
  redirect("/proprietar");
}

/* ---------- Proprietate + extras CF ---------- */

const propertySchema = z.object({
  kind: z.enum(["apartament", "casa"]),
  address: z.string().trim().min(8, "Scrie adresa completă (stradă, număr, bloc, apartament)."),
  sector: z.enum(SECTORS, { error: "Alege sectorul sau Ilfov." }),
  cfNumber: z.string().trim().regex(/^\d{3,9}(-C\d+(-U\d+)?)?$/i, "Numărul cărții funciare are forma 123456 sau 123456-C1-U5."),
  cfUat: z.string().trim().optional(),
  isCoOwner: z.enum(["da", "nu"]),
  coOwnerNames: z.string().trim().optional(),
});

export async function submitProperty(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser(["owner", "admin"]);
  const parsed = propertySchema.safeParse(Object.fromEntries([...data.entries()].filter(([, v]) => typeof v === "string")));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const p = parsed.data;
  const coOwner = p.isCoOwner === "da";
  if (coOwner && !p.coOwnerNames) return { error: "Scrie numele celorlalți coproprietari." };
  if (coOwner && data.get("coOwnersConsent") !== "on") return { error: "Confirmă că ceilalți coproprietari sunt de acord cu vânzarea." };
  if (data.get("noAgencyContract") !== "on")
    return { error: "Poți publica doar dacă nu ai semnat contract de intermediere pentru această locuință." };

  const pdf = await fileToBuffer(data.get("extract"));
  if (!pdf) return { error: "Încarcă extrasul de carte funciară (PDF din MyEterra)." };
  if (pdf.length > MAX_PDF_BYTES) return { error: "Fișierul e prea mare (maxim 10 MB)." };
  if (!isPdf(pdf)) return { error: "Extrasul trebuie să fie fișierul PDF descărcat din MyEterra." };
  const file = data.get("extract") as File;

  const [{ count }] = await sql<{ count: number }[]>`select count(*)::int as count from properties where owner_id = ${user.id}`;
  if (count >= 5) return { error: "Ai atins limita de proprietăți pentru un cont. Scrie-ne dacă ai nevoie de mai multe." };

  const checkId = await sql.begin(async (tx) => {
    const [prop] = await tx<{ id: string }[]>`
      insert into properties (owner_id, kind, address, sector, cf_number, cf_uat)
      values (${user.id}, ${p.kind}, ${p.address}, ${p.sector}, ${p.cfNumber}, ${p.cfUat || null})
      returning id`;
    const [check] = await tx<{ id: string }[]>`
      insert into ownership_checks (property_id, user_id, is_co_owner, co_owner_names, co_owners_consent, no_agency_contract)
      values (${prop.id}, ${user.id}, ${coOwner}, ${p.coOwnerNames || null}, ${coOwner}, true)
      returning id`;
    await tx`insert into documents (ownership_check_id, filename, mime, size_bytes, sha256, data)
             values (${check.id}, ${file.name.slice(0, 200)}, 'application/pdf', ${pdf.length}, ${sha256(pdf)}, ${pdf})`;
    return check.id;
  });

  // Verificarea automată. Fără AI configurat, cazul merge direct la revizuire umană.
  const identity = await latestIdentity(user.id);
  const reading = await readLandRegistryExtract(pdf);
  const decision = decideOwnership({
    reading,
    identityName: identity?.verifiedName ?? null,
    identityApproved: identity?.status === "approved",
    cfNumber: p.cfNumber,
    isCoOwner: coOwner,
  });
  await sql`
    update ownership_checks set
      status = ${decision.status},
      ai_result = ${reading ? sql.json(reading as never) : null},
      ai_flags = ${decision.flags},
      extract_issued_on = ${reading?.issuedOn ?? null},
      decision_reason = ${decision.reason ?? null},
      decided_at = ${decision.status === "manual_review" ? null : new Date()}
    where id = ${checkId}`;
  if (decision.status !== "manual_review") await sql`delete from documents where ownership_check_id = ${checkId}`;
  await audit(user.id, "proprietate.trimisa", checkId, { decision: decision.status, flags: decision.flags });

  revalidatePath("/proprietar");
  redirect("/proprietar");
}

/* ---------- Anunțuri ---------- */

const listingSchema = z.object({
  propertyId: z.uuid(),
  title: z.string().trim().min(10, "Titlul are minim 10 caractere.").max(100, "Titlul are maxim 100 de caractere."),
  description: z.string().trim().min(80, "Descrierea are minim 80 de caractere.").max(5000),
  priceEur: z.coerce.number().int("Prețul e un număr întreg.").min(5000, "Prețul pare prea mic.").max(10_000_000),
  rooms: z.coerce.number().int().min(1).max(10),
  areaM2: z.coerce.number().min(10, "Suprafața pare prea mică.").max(2000),
  floor: z.string().trim().max(30).optional(),
  yearBuilt: z.union([z.literal(""), z.coerce.number().int().min(1850).max(2030)]).optional(),
});

export async function createListing(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser(["owner", "admin"]);
  const parsed = listingSchema.safeParse(Object.fromEntries([...data.entries()].filter(([, v]) => typeof v === "string")));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const l = parsed.data;

  const allowed = await canPublishFor(user.id, l.propertyId);
  if (!allowed.ok) return { error: allowed.why };

  const signals = agencySignals(`${l.title}\n${l.description}`);
  if (signals.length)
    return { error: `Anunțul conține formulări de agenție (${signals.join(", ")}). Pe platformă nu se percep comisioane și nu publică agenții.` };

  const photos: { buf: Buffer; mime: string }[] = [];
  for (const f of data.getAll("photos")) {
    const buf = await fileToBuffer(f);
    if (!buf) continue;
    if (buf.length > MAX_PHOTO_BYTES) return { error: "O fotografie depășește 6 MB." };
    const mime = imageMime(buf);
    if (!mime) return { error: "Fotografiile trebuie să fie JPG, PNG sau WebP." };
    photos.push({ buf, mime });
  }
  if (photos.length < 3) return { error: "Adaugă cel puțin 3 fotografii." };
  if (photos.length > MAX_PHOTOS) return { error: `Maxim ${MAX_PHOTOS} fotografii.` };

  // Semnal anti-agenți: aceleași poze apar în anunțurile altui cont.
  const hashes = photos.map((p) => sha256(p.buf));
  const [dup] = await sql`
    select 1 from listing_photos ph join listings li on li.id = ph.listing_id
    where ph.sha256 = any(${hashes}) and li.owner_id <> ${user.id} limit 1`;
  const flags = dup ? ["poze identice cu alt cont"] : [];

  const id = await sql.begin(async (tx) => {
    const [row] = await tx<{ id: string }[]>`
      insert into listings (property_id, owner_id, title, description, price_eur, rooms, area_m2, floor, year_built, flags)
      values (${l.propertyId}, ${user.id}, ${l.title}, ${l.description}, ${l.priceEur}, ${l.rooms}, ${l.areaM2},
              ${l.floor || null}, ${l.yearBuilt === "" || l.yearBuilt === undefined ? null : l.yearBuilt}, ${flags})
      returning id`;
    for (const [i, p] of photos.entries()) {
      await tx`insert into listing_photos (listing_id, position, mime, sha256, data)
               values (${row.id}, ${i}, ${p.mime}, ${hashes[i]}, ${p.buf})`;
    }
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

  const [l] = await sql<{ propertyId: string; flags: string[] }[]>`
    select property_id, flags from listings where id = ${id} and owner_id = ${user.id}`;
  if (!l) return;
  if (status === "published") {
    if (!(await canPublishFor(user.id, l.propertyId)).ok) return;
    const [{ active }] = await sql<{ active: number }[]>`
      select count(*)::int as active from listings where owner_id = ${user.id} and status = 'published' and id <> ${id}`;
    if (active >= MAX_ACTIVE_LISTINGS) return;
    // Anunțurile semnalate (ex. poze duplicate) așteaptă un om înainte de publicare.
    if (l.flags.length > 0) return;
  }
  await sql`
    update listings set status = ${status}, updated_at = now(),
      published_at = case when ${status} = 'published' then coalesce(published_at, now()) else published_at end
    where id = ${id} and owner_id = ${user.id}`;
  await audit(user.id, `anunt.${status}`, id);
  revalidatePath("/proprietar");
  revalidatePath("/anunturi");
}
