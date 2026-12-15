"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { sql } from "@/lib/db";
import { audit, requireUser } from "@/lib/auth";
import { getL } from "@/lib/locale";
import { fileToBuffer, isPdf, pdfActiveContent, MAX_PDF_BYTES, MAX_PHOTOS, sha256 } from "@/lib/files";
import { readPhotos, photosSeenElsewhere } from "@/lib/listing-photos";
import { textFlags } from "@/lib/listing-review";
import { importListingFromUrl } from "@/lib/listing-fetch";
import { parsePastedText, phoneFromText } from "@/lib/listing-import";
import { sanitizeExtra, type ExtraFields } from "@/lib/listing-facts";
import { ImportError } from "@/lib/listing-fetch";
import { portalFor } from "@/lib/portals";
import { readPastedListing } from "@/lib/ai";
import { BUCURESTI, COUNTIES, isCounty, isSector } from "@/lib/ro-geo";
import { cfKey, latestIdentity } from "@/lib/owner";
import { runOwnershipCheck } from "@/lib/checks";
import { notifyAlerts } from "@/lib/alerts";
import { emailConfigured, sendEmail } from "@/lib/email";
import { SITE_URL } from "@/lib/site";
import { getStaged, newClaimToken, stagedByToken, tokenHash } from "@/lib/staged";
import { CF_RE, inviteMessage, isConsentMethod, PHONE_RE, stagedExpireDays, stagedProblems } from "@/lib/staged-rules";
import type { FormState } from "@/components/form";

const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v);

/* ---------- Echipa: pornește de la un link sau de la zero ---------- */

export async function startStaged(_: FormState, data: FormData): Promise<FormState> {
  const admin = await requireUser(["admin"]);
  const url = String(data.get("url") ?? "").trim().slice(0, 1000);
  let fields: Record<string, unknown> = {};
  let photos: { photo: { data: Buffer; thumb: Buffer; mime: string; dhash: string }; sourceUrl: string }[] = [];
  let note: string | null = null;
  let extra: ExtraFields = {};
  let status: "ok" | "partial" | "blocked" | "error" | "manual" = "manual";
  const portal = url ? portalFor(url) : null;
  if (url) {
    try {
      const r = await importListingFromUrl(url);
      const d = r.data;
      fields = {
        title: d.title, description: d.description, priceEur: d.priceEur, mode: d.mode ?? "vanzare", rooms: d.rooms,
        areaM2: d.areaM2, floor: d.floor?.slice(0, 30) ?? null, yearBuilt: d.yearBuilt, kind: d.kind ?? "apartament",
        locality: d.locality?.slice(0, 80) ?? null,
      };
      photos = r.photos;
      note = r.note;
      extra = sanitizeExtra(r.data.extra);
      status = r.status;
    } catch (e) {
      // Site-ul blochează citirea sau linkul nu e bun: nu ocolim protecția; continuăm cu textul lipit sau manual.
      status = e instanceof ImportError ? e.kind : "error";
      const why = e instanceof Error ? e.message.replace(/\.$/, "") : "eroare";
      note = status === "blocked"
        ? `${portal?.label ?? "site-ul"} nu permite citirea automată (${why}). ${portal?.blockedHint ? "" : "Copiază textul anunțului și lipește-l mai jos."}${portal?.blockedHint ?? ""}`.trim()
        : `nu am putut citi linkul: ${why}. Lipește textul anunțului sau completează manual.`;
    }
  }
  const id = await sql.begin(async (tx) => {
    const [row] = await tx<{ id: string }[]>`
      insert into staged_listings (created_by, source_url, import_note, portal, extract_status, extracted_at, extra,
                                   kind, mode, title, description, price_eur, rooms, area_m2, floor, year_built, locality)
      values (${admin.id}, ${url || null}, ${note}, ${portal?.id ?? "manual"}, ${status}, ${url ? new Date() : null}, ${sql.json(extra as never)}, ${(fields.kind as string) ?? "apartament"}, ${(fields.mode as string) ?? "vanzare"},
              ${(fields.title as string) ?? null}, ${(fields.description as string) ?? null}, ${(fields.priceEur as number) ?? null},
              ${(fields.rooms as number) ?? null}, ${(fields.areaM2 as number) ?? null}, ${(fields.floor as string) ?? null},
              ${(fields.yearBuilt as number) ?? null}, ${(fields.locality as string) ?? null})
      returning id`;
    for (const [i, p] of photos.entries()) {
      await tx`insert into staged_photos (staged_id, position, mime, sha256, data, thumb, dhash, source_url)
               values (${row.id}, ${i}, ${p.photo.mime}, ${sha256(p.photo.data)}, ${p.photo.data}, ${p.photo.thumb}, ${p.photo.dhash}::bit(64), ${p.sourceUrl})`;
    }
    return row.id;
  });
  await audit(admin.id, "pregatit.creat", id, { url: url || undefined, poze: photos.length });
  const pasted = String(data.get("pasted") ?? "").trim();
  if (pasted.length >= 30) {
    redirect(`/admin/pentru-proprietar/${id}?completat=${await applyPastedText(id, pasted)}&t=${Date.now()}`);
  }
  redirect(`/admin/pentru-proprietar/${id}`);
}

/* ---------- Echipa: completează din textul copiat din anunț ---------- */

const MAX_PASTE = 20000;

/** Citește textul lipit (cu AI dacă e cheia, altfel cu reguli simple) și completează câmpurile goale sau găsite. */
async function applyPastedText(id: string, raw: string): Promise<"ai" | "reguli"> {
  const text = raw.slice(0, MAX_PASTE);
  const ai = await readPastedListing(text);
  const fb = parsePastedText(text, COUNTIES);
  const r = ai
    ? {
        title: ai.title, description: ai.description, mode: ai.mode, kind: ai.kind, rooms: ai.rooms, areaM2: ai.areaM2, floor: ai.floor,
        yearBuilt: ai.yearBuilt, county: ai.county, sector: ai.sector, locality: ai.locality, ownerName: ai.ownerName,
        ownerPhone: ai.ownerPhone ? phoneFromText(ai.ownerPhone) : null,
        priceEur: ai.currency === "EUR" && ai.priceAmount ? Math.round(ai.priceAmount) : null,
        extra: {
          sellerType: ai.sellerType, agencyName: ai.agencyName, publishedAddress: ai.publishedAddress, neighborhood: ai.zone,
          builtAreaM2: ai.builtAreaM2, totalFloors: ai.totalFloors, bathrooms: ai.bathrooms, heating: ai.heating, condition: ai.condition,
          amenities: ai.amenities, features: ai.features, vatInfo: ai.vatInfo, commissionInfo: ai.commissionInfo, depositInfo: ai.depositInfo,
          areaInfo: ai.areaInfo, availability: ai.availability, contactName: ai.ownerName,
          originalPrice: ai.priceAmount && ai.currency !== "EUR" ? `${ai.priceAmount} ${ai.currency ?? ""}`.trim() : null,
        } as ExtraFields,
        notes: [
          "completat cu AI: verifică fiecare câmp",
          ...(ai.priceAmount && ai.currency !== "EUR" ? [`preț în ${ai.currency ?? "monedă necunoscută"}: ${ai.priceAmount}, necompletat`] : []),
          ...(ai.zone ? [`zona: ${ai.zone}`] : []),
          ...ai.notes,
        ],
      }
    : fb;
  // Tot ce vine din text (sau din AI) e verificat ca orice altă intrare de formular.
  const clean = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
  const inRange = (v: unknown, a: number, b: number) => (typeof v === "number" && Number.isFinite(v) && v >= a && v <= b ? v : null);
  const title = clean(r.title, 100);
  const county = isCounty(r.county) ? r.county : null;
  const sector = county === BUCURESTI && isSector(r.sector) ? r.sector : null;
  const description = clean(r.description, 5000)
    ?.replace(/(?:\+?40|0)[\s.-]?7(?:[\s.-]?\d){8}/g, "")
    .replace(/https?:\/\/\S+|www\.\S+/gi, "")
    .trim() ?? null;
  await sql`
    update staged_listings set
      title = coalesce(${title && title.length >= 10 ? title : null}::text, title),
      description = coalesce(${description && description.length >= 20 ? description : null}::text, description),
      mode = coalesce(${r.mode === "vanzare" || r.mode === "inchiriere" ? r.mode : null}::text, mode),
      kind = coalesce(${r.kind === "apartament" || r.kind === "casa" ? r.kind : null}::text, kind),
      price_eur = coalesce(${inRange(r.priceEur, 1, 10_000_000)}::int, price_eur),
      rooms = coalesce(${inRange(r.rooms, 1, 10)}::int, rooms),
      area_m2 = coalesce(${inRange(r.areaM2, 10, 2000)}::numeric, area_m2),
      floor = coalesce(${clean(r.floor, 30)}::text, floor),
      year_built = coalesce(${inRange(r.yearBuilt, 1850, 2030)}::int, year_built),
      county = coalesce(${county}::text, county),
      sector = case when ${county}::text is null then sector else ${sector}::text end,
      locality = case when ${county}::text is null then locality when ${county}::text = ${BUCURESTI}::text then ${BUCURESTI}::text
                      else coalesce(${clean(r.locality, 80)}::text, locality) end,
      owner_name = coalesce(owner_name, ${clean(r.ownerName, 120)}::text),
      owner_phone = coalesce(owner_phone, ${r.ownerPhone && PHONE_RE.test(r.ownerPhone) ? r.ownerPhone : null}::text),
      import_note = concat_ws(' · ', import_note, ${r.notes.map((n) => String(n).slice(0, 200)).slice(0, 8).join("; ")}::text),
      extra = extra || ${sql.json(sanitizeExtra(r.extra) as never)}::jsonb,
      extract_status = case when extract_status in ('ok', 'partial') then extract_status else 'text' end,
      extracted_at = now(),
      updated_at = now()
    where id = ${id}`;
  return ai ? "ai" : "reguli";
}

export async function fillStagedFromText(_: FormState, data: FormData): Promise<FormState> {
  const admin = await requireUser(["admin"]);
  const id = String(data.get("id") ?? "");
  const text = String(data.get("pasted") ?? "").trim();
  const s = await getStaged(id);
  if (!s || s.status === "claimed" || s.status === "cancelled") return { error: "Anunțul pregătit nu mai poate fi modificat." };
  if (s.listingId) return { error: "Anunțul e deja publicat: modifică-l din pagina anunțului." };
  if (text.length < 30) return { error: "Lipește tot textul anunțului (titlu, preț, caracteristici, descriere)." };
  const how = await applyPastedText(id, text);
  await audit(admin.id, "pregatit.din_text", id, { caractere: text.length, cum: how });
  revalidatePath(`/admin/pentru-proprietar/${id}`);
  redirect(`/admin/pentru-proprietar/${id}?completat=${how}&t=${Date.now()}`);
}

/* ---------- Echipa: salvează datele (acord, locuință, anunț, poze, extras) ---------- */

const str = (data: FormData, k: string, max: number) => {
  const v = String(data.get(k) ?? "").trim();
  return v ? v.slice(0, max) : null;
};
const num = (data: FormData, k: string) => {
  const v = Number(String(data.get(k) ?? "").replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(v) && v > 0 ? v : null;
};

export async function saveStaged(_: FormState, data: FormData): Promise<FormState> {
  const admin = await requireUser(["admin"]);
  const L = await getL();
  const id = String(data.get("id") ?? "");
  const s = await getStaged(id);
  if (!s || s.status === "claimed" || s.status === "cancelled") return { error: "Anunțul pregătit nu mai poate fi modificat." };

  const consentOn = str(data, "consentOn", 10);
  if (consentOn && !/^\d{4}-\d{2}-\d{2}$/.test(consentOn)) return { error: "Data acordului nu e validă." };
  const method = str(data, "consentMethod", 20);
  const phone = str(data, "ownerPhone", 20)?.replace(/\s/g, "") ?? null;
  if (phone && !PHONE_RE.test(phone)) return { error: "Telefonul proprietarului trebuie să fie un mobil românesc (07xxxxxxxx)." };
  const email = str(data, "ownerEmail", 200)?.toLowerCase() ?? null;
  const cf = str(data, "cfNumber", 40)?.replace(/\s/g, "") ?? null;
  if (cf && !CF_RE.test(cf)) return { error: "Numărul cărții funciare are forma 123456 sau 123456-C1-U5." };

  // Extrasul CF, dacă echipa îl are deja (ex. cerut din MyEterra cu acordul proprietarului).
  const pdf = await fileToBuffer(data.get("extract"));
  if (pdf) {
    if (pdf.length > MAX_PDF_BYTES) return { error: "Extrasul e prea mare (maxim 10 MB)." };
    if (!isPdf(pdf)) return { error: "Extrasul trebuie să fie PDF-ul din MyEterra." };
    if (pdfActiveContent(pdf).length) return { error: "PDF-ul conține elemente active. Folosește fișierul original din MyEterra." };
  }

  await sql`
    update staged_listings set
      owner_name = ${str(data, "ownerName", 120)}, owner_phone = ${phone}, owner_email = ${email},
      consent_on = ${consentOn}, consent_method = ${isConsentMethod(method) ? method : null}, consent_note = ${str(data, "consentNote", 500)},
      address = ${str(data, "address", 200)}, cf_number = ${cf}, cf_uat = ${str(data, "cfUat", 80)},
      updated_at = now()
    where id = ${id}`;
  if (pdf) {
    const f = data.get("extract") as File;
    await sql`update staged_listings set extract_filename = ${f.name.slice(0, 200)}, extract_sha256 = ${sha256(pdf)}, extract_data = ${pdf} where id = ${id}`;
  }

  // Conținutul anunțului se schimbă aici doar până la publicare; după, din pagina obișnuită de editare.
  if (!s.listingId) {
    const county = str(data, "county", 40);
    const inBucharest = county === BUCURESTI;
    const mode = data.get("mode") === "inchiriere" ? "inchiriere" : "vanzare";
    const kind = data.get("kind") === "casa" ? "casa" : "apartament";
    const year = num(data, "yearBuilt");
    await sql`
      update staged_listings set
        kind = ${kind}, county = ${isCounty(county) ? county : null},
        sector = ${inBucharest ? str(data, "sector", 20) : null}, locality = ${inBucharest ? BUCURESTI : str(data, "locality", 80)},
        mode = ${mode}, title = ${str(data, "title", 100)}, description = ${str(data, "description", 5000)},
        price_eur = ${num(data, "priceEur") ? Math.round(num(data, "priceEur")!) : null}, rooms = ${num(data, "rooms") ? Math.round(num(data, "rooms")!) : null},
        area_m2 = ${num(data, "areaM2")}, floor = ${str(data, "floor", 30)},
        year_built = ${year && year >= 1850 && year <= 2030 ? Math.round(year) : null}
      where id = ${id}`;

    const existing = await sql<{ id: string }[]>`select id from staged_photos where staged_id = ${id}`;
    const remove = data.getAll("removePhoto").map(String).filter((p) => existing.some((e) => e.id === p));
    const read = await readPhotos(data, L);
    if ("error" in read) return read;
    if (existing.length - remove.length + read.photos.length > MAX_PHOTOS)
      return { error: `Maxim ${MAX_PHOTOS} fotografii: șterge câteva înainte să adaugi altele.` };
    await sql.begin(async (tx) => {
      if (remove.length) await tx`delete from staged_photos where staged_id = ${id} and id = any(${remove})`;
      const [{ maxPos }] = await tx<{ maxPos: number }[]>`select coalesce(max(position), -1)::int as max_pos from staged_photos where staged_id = ${id}`;
      for (const [i, p] of read.photos.entries()) {
        await tx`insert into staged_photos (staged_id, position, mime, sha256, data, thumb, dhash)
                 values (${id}, ${maxPos + 1 + i}, ${p.mime}, ${sha256(p.data)}, ${p.data}, ${p.thumb}, ${p.dhash}::bit(64))`;
      }
      const cover = String(data.get("cover") ?? "");
      if (isId(cover) && !remove.includes(cover)) {
        await tx`update staged_photos set position = position + 1 where staged_id = ${id}`;
        await tx`update staged_photos set position = 0 where staged_id = ${id} and id = ${cover}`;
      }
    });
  }
  await audit(admin.id, "pregatit.modificat", id);
  revalidatePath(`/admin/pentru-proprietar/${id}`);
  return { ok: "Am salvat." };
}

async function problemsFor(id: string) {
  const s = await getStaged(id);
  if (!s) return { s: null, problems: ["anunț inexistent"] };
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from staged_photos where staged_id = ${id}`;
  const photoCount = s.listingId ? Math.max(n, 3) : n;
  return { s, problems: stagedProblems({ ...s, consentOn: s.consentOn }, photoCount) };
}

/* ---------- Echipa: publică imediat, cu eticheta „în curs de verificare” ---------- */

export async function publishStaged(_: FormState, data: FormData): Promise<FormState> {
  const admin = await requireUser(["admin"]);
  const id = String(data.get("id") ?? "");
  const { s, problems } = await problemsFor(id);
  if (!s || s.status === "claimed" || s.status === "cancelled") return { error: "Anunțul pregătit nu mai poate fi publicat de aici." };
  if (s.listingId) return { error: "Anunțul e deja publicat." };
  if (problems.length) return { error: `Mai lipsesc: ${problems.join("; ")}.` };
  if (data.get("confirm") !== "on") return { error: "Confirmă că proprietarul a fost de acord cu publicarea." };

  const photos = await sql<{ dhash: string }[]>`select dhash::text as dhash from staged_photos where staged_id = ${id} and dhash is not null`;
  const dup = await photosSeenElsewhere(photos, admin.id);
  const flags = [...textFlags(s.title!, s.description!), ...(dup ? [dup] : [])];

  const listingId = await sql.begin(async (tx) => {
    const [prop] = await tx<{ id: string }[]>`
      insert into properties (owner_id, kind, address, county, locality, sector, cf_number, cf_uat)
      values (${admin.id}, ${s.kind}, ${s.address}, ${s.county}, ${s.locality}, ${s.sector}, ${s.cfNumber ?? ""}, ${s.cfUat})
      returning id`;
    const [l] = await tx<{ id: string }[]>`
      insert into listings (property_id, owner_id, title, description, mode, price_eur, rooms, area_m2, floor, year_built, flags,
                            status, approved_at, published_at, prepared_by_team, awaiting_owner)
      values (${prop.id}, ${admin.id}, ${s.title}, ${s.description}, ${s.mode}, ${s.priceEur}, ${s.rooms}, ${s.areaM2}, ${s.floor}, ${s.yearBuilt},
              ${flags}, 'published', now(), now(), true, true)
      returning id`;
    await tx`insert into listing_photos (listing_id, position, mime, sha256, data, thumb, dhash, processed_at)
             select ${l.id}, row_number() over (order by position, created_at) - 1, mime, sha256, data, thumb, dhash, now()
             from staged_photos where staged_id = ${id}`;
    await tx`insert into listing_price_history (listing_id, price_eur) values (${l.id}, ${s.priceEur})`;
    await tx`update staged_listings set listing_id = ${l.id}, updated_at = now() where id = ${id}`;
    await tx`delete from staged_photos where staged_id = ${id}`;
    return l.id;
  });
  await audit(admin.id, "pregatit.publicat", id, { anunt: listingId, flags });
  after(() => notifyAlerts(listingId));
  revalidatePath(`/admin/pentru-proprietar/${id}`);
  revalidatePath("/anunturi");
  redirect(`/admin/pentru-proprietar/${id}?publicat=1`);
}

/** Pauză, republicare sau ștergere pentru un anunț publicat de echipă și încă nepreluat. */
export async function stagedListingStatus(data: FormData) {
  const admin = await requireUser(["admin"]);
  const id = String(data.get("id") ?? "");
  const status = String(data.get("status") ?? "");
  if (!["published", "paused", "removed"].includes(status)) return;
  const s = await getStaged(id);
  if (!s?.listingId || s.claimedAt) return;
  await sql`update listings set status = ${status}, updated_at = now() where id = ${s.listingId} and awaiting_owner and status <> 'removed'`;
  await audit(admin.id, `pregatit.anunt.${status}`, id);
  revalidatePath(`/admin/pentru-proprietar/${id}`);
  revalidatePath("/anunturi");
}

/* ---------- Echipa: linkul pentru proprietar ---------- */

export async function inviteStaged(_: FormState, data: FormData): Promise<FormState> {
  const admin = await requireUser(["admin"]);
  const id = String(data.get("id") ?? "");
  const { s, problems } = await problemsFor(id);
  if (!s || s.status === "claimed" || s.status === "cancelled") return { error: "Anunțul pregătit nu mai e activ." };
  if (problems.length) return { error: `Mai lipsesc: ${problems.join("; ")}.` };

  const token = newClaimToken();
  const days = stagedExpireDays();
  await sql`
    update staged_listings set status = 'invited', token_hash = ${tokenHash(token)}, invited_at = now(), updated_at = now(),
      token_expires_at = ${days ? sql`now() + make_interval(days => ${days}::int)` : null}
    where id = ${id}`;
  const link = `${SITE_URL}/revendica/${token}`;
  let mail = "";
  if (s.ownerEmail && emailConfigured()) {
    const r = await sendEmail({ to: s.ownerEmail, subject: "Anunțul locuinței dumneavoastră e pregătit", text: inviteMessage(s.ownerName, link, Boolean(s.listingId)) });
    mail = r === "sent" ? ` Am trimis linkul și pe e-mail la ${s.ownerEmail}.` : " E-mailul nu a plecat; trimite linkul manual.";
  }
  await audit(admin.id, "pregatit.invitatie", id, { email: mail.includes("Am trimis") });
  revalidatePath(`/admin/pentru-proprietar/${id}`);
  return {
    ok: `Linkul pentru proprietar (îl vezi doar acum; dacă îl pierzi, generează altul): ${link}${mail}\n\nMesaj de trimis prin SMS sau WhatsApp:\n${inviteMessage(s.ownerName, link, Boolean(s.listingId))}`,
  };
}

export async function cancelStaged(data: FormData) {
  const admin = await requireUser(["admin"]);
  const id = String(data.get("id") ?? "");
  const s = await getStaged(id);
  if (!s || s.status === "claimed") return;
  await sql.begin(async (tx) => {
    await tx`update staged_listings set status = 'cancelled', token_hash = null, extract_data = null, owner_phone = null, owner_email = null, updated_at = now()
             where id = ${id}`;
    await tx`delete from staged_photos where staged_id = ${id}`;
    if (s.listingId) await tx`update listings set status = 'removed', updated_at = now() where id = ${s.listingId} and awaiting_owner`;
  });
  await audit(admin.id, "pregatit.anulat", id);
  revalidatePath("/admin/pentru-proprietar");
  revalidatePath("/anunturi");
  redirect("/admin/pentru-proprietar");
}

/** Ștergere definitivă (pagina din istoric dispare). Anunțul publicat de echipă și nepreluat se scoate de pe site. */
export async function deleteStaged(data: FormData) {
  const admin = await requireUser(["admin"]);
  const id = String(data.get("id") ?? "");
  const s = await getStaged(id);
  if (!s || s.status === "claimed") return;
  if (data.get("confirm") !== "on") redirect(`/admin/pentru-proprietar/${id}?eroare=confirma`);
  await sql.begin(async (tx) => {
    if (s.listingId) await tx`update listings set status = 'removed', updated_at = now() where id = ${s.listingId} and awaiting_owner`;
    await tx`delete from staged_listings where id = ${id}`;
  });
  await audit(admin.id, "pregatit.sters", id, { titlu: s.title });
  revalidatePath("/admin/pentru-proprietar");
  revalidatePath("/anunturi");
  redirect("/admin/pentru-proprietar");
}

/* ---------- Proprietarul: preia anunțul pe contul lui ---------- */

export async function claimStaged(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser(["owner"]);
  const L = await getL();
  const token = String(data.get("token") ?? "");
  const s = await stagedByToken(token);
  if (!s) return { error: L("Linkul nu mai e valabil. Cere echipei unul nou.", "This link is no longer valid. Ask the team for a new one.") };

  if (data.get("confirmOwner") !== "on")
    return { error: L("Confirmă că ești proprietarul locuinței și că ești de acord cu anunțul.", "Confirm that you own the home and agree with the listing.") };
  if (data.get("noAgencyContract") !== "on")
    return { error: L("Poți publica doar dacă nu ai semnat contract de intermediere pentru această locuință.", "You can only publish if you have not signed an agency contract for this home.") };
  const cf = String(data.get("cfNumber") ?? "").replace(/\s/g, "");
  if (!CF_RE.test(cf)) return { error: L("Numărul cărții funciare are forma 123456 sau 123456-C1-U5.", "The land register number looks like 123456 or 123456-C1-U5.") };
  const coOwner = data.get("isCoOwner") === "da";
  const coOwnerNames = String(data.get("coOwnerNames") ?? "").trim().slice(0, 300) || null;
  if (coOwner && !coOwnerNames) return { error: L("Scrie numele celorlalți coproprietari.", "Write the names of the other co-owners.") };
  if (coOwner && data.get("coOwnersConsent") !== "on")
    return { error: L("Confirmă că ceilalți coproprietari sunt de acord.", "Confirm that the other co-owners agree.") };

  let pdf = await fileToBuffer(data.get("extract"));
  let pdfName = (data.get("extract") as File | null)?.name?.slice(0, 200) ?? "extras.pdf";
  if (pdf) {
    if (pdf.length > MAX_PDF_BYTES) return { error: L("Fișierul e prea mare (maxim 10 MB).", "The file is too large (10 MB max).") };
    if (!isPdf(pdf)) return { error: L("Extrasul trebuie să fie fișierul PDF descărcat din MyEterra.", "The extract must be the PDF downloaded from MyEterra.") };
    if (pdfActiveContent(pdf).length) return { error: L("PDF-ul conține elemente active. Încarcă fișierul original din MyEterra.", "The PDF contains active content. Upload the original file from MyEterra.") };
  } else if (s.hasExtract) {
    const [row] = await sql<{ data: Buffer; name: string | null }[]>`select extract_data as data, extract_filename as name from staged_listings where id = ${s.id}`;
    pdf = row.data;
    pdfName = row.name ?? pdfName;
  } else {
    return { error: L("Încarcă extrasul de carte funciară (PDF din MyEterra).", "Upload the land register extract (PDF from MyEterra).") };
  }

  const identity = await latestIdentity(user.id);
  const needIdentity = identity?.status !== "approved" && identity?.status !== "pending";
  const idName = String(data.get("idName") ?? "").trim().slice(0, 120);
  const callPref = String(data.get("callPref") ?? "").trim().slice(0, 200) || null;
  if (needIdentity) {
    if (idName.length < 3) return { error: L("Scrie numele exact ca în buletin.", "Write your name exactly as on your ID.") };
    if (data.get("idConsent") !== "on") return { error: L("Avem nevoie de acordul tău pentru verificarea identității.", "We need your consent to verify your identity.") };
  }

  const [again] = await sql`
    select 1 from properties p where p.owner_id = ${user.id} and upper(regexp_replace(p.cf_number, '\\s', '', 'g')) = ${cfKey(cf)} and p.county = ${s.county}`;
  if (again) return { error: L("Ai adăugat deja această locuință în contul tău.", "You have already added this home to your account.") };
  const [{ count }] = await sql<{ count: number }[]>`select count(*)::int as count from properties where owner_id = ${user.id}`;
  if (count >= 5) return { error: L("Ai atins limita de proprietăți pentru un cont. Scrie-ne.", "You have reached the limit of homes per account. Write to us.") };

  const result = await sql.begin(async (tx) => {
    const [locked] = await tx<{ listingId: string | null }[]>`
      select listing_id from staged_listings where id = ${s.id} and status = 'invited' for update`;
    if (!locked) return null;
    const [live] = locked.listingId
      ? await tx<{ id: string; propertyId: string }[]>`select id, property_id from listings where id = ${locked.listingId} and status <> 'removed'`
      : [];
    let propertyId: string;
    let listingId: string;
    if (live) {
      // Anunțul publicat de echipă trece pe contul proprietarului, cu tot cu conversațiile și programările.
      propertyId = live.propertyId;
      listingId = live.id;
      await tx`update properties set owner_id = ${user.id}, cf_number = ${cf}, address = coalesce(${s.address}, address) where id = ${propertyId}`;
      await tx`update listings set owner_id = ${user.id}, updated_at = now() where id = ${listingId}`;
      await tx`update conversations set owner_id = ${user.id} where listing_id = ${listingId}`;
      await tx`update viewings set owner_id = ${user.id} where listing_id = ${listingId}`;
      await tx`update open_houses set owner_id = ${user.id} where listing_id = ${listingId}`;
    } else {
      // Varianta fără publicare: ciorna intră singură la aprobare după verificare.
      const [prop] = await tx<{ id: string }[]>`
        insert into properties (owner_id, kind, address, county, locality, sector, cf_number, cf_uat)
        values (${user.id}, ${s.kind}, ${s.address}, ${s.county}, ${s.locality}, ${s.sector}, ${cf}, ${s.cfUat}) returning id`;
      propertyId = prop.id;
      const photos = await tx<{ dhash: string }[]>`select dhash::text as dhash from staged_photos where staged_id = ${s.id} and dhash is not null`;
      const dup = await photosSeenElsewhere(photos, user.id);
      const flags = [...textFlags(s.title ?? "", s.description ?? ""), ...(dup ? [dup] : [])];
      const [l] = await tx<{ id: string }[]>`
        insert into listings (property_id, owner_id, title, description, mode, price_eur, rooms, area_m2, floor, year_built, flags,
                              prepared_by_team, publish_when_verified)
        values (${propertyId}, ${user.id}, ${s.title}, ${s.description}, ${s.mode}, ${s.priceEur}, ${s.rooms}, ${s.areaM2}, ${s.floor}, ${s.yearBuilt},
                ${flags}, true, true) returning id`;
      listingId = l.id;
      await tx`insert into listing_photos (listing_id, position, mime, sha256, data, thumb, dhash, processed_at)
               select ${listingId}, row_number() over (order by position, created_at) - 1, mime, sha256, data, thumb, dhash, now()
               from staged_photos where staged_id = ${s.id}`;
      await tx`insert into listing_price_history (listing_id, price_eur) values (${listingId}, ${s.priceEur})`;
    }
    const [check] = await tx<{ id: string }[]>`
      insert into ownership_checks (property_id, user_id, is_co_owner, co_owner_names, co_owners_consent, no_agency_contract, document_sha256)
      values (${propertyId}, ${user.id}, ${coOwner}, ${coOwnerNames}, ${coOwner}, true, ${sha256(pdf!)}) returning id`;
    await tx`insert into documents (ownership_check_id, filename, mime, size_bytes, sha256, data)
             values (${check.id}, ${pdfName}, 'application/pdf', ${pdf!.length}, ${sha256(pdf!)}, ${pdf!})`;
    if (needIdentity) {
      await tx`insert into identity_checks (user_id, provider, status, verified_name, call_pref) values (${user.id}, 'manual', 'pending', ${idName}, ${callPref})`;
    }
    await tx`update staged_listings set status = 'claimed', claimed_by = ${user.id}, claimed_at = now(), listing_id = ${listingId},
               token_hash = null, extract_data = null, updated_at = now() where id = ${s.id}`;
    await tx`delete from staged_photos where staged_id = ${s.id}`;
    return { checkId: check.id, listingId };
  });
  if (!result) return { error: L("Linkul nu mai e valabil. Cere echipei unul nou.", "This link is no longer valid. Ask the team for a new one.") };

  await audit(user.id, "pregatit.revendicat", s.id, { anunt: result.listingId, verificare: result.checkId });
  after(() => runOwnershipCheck(result.checkId));
  revalidatePath("/proprietar");
  redirect("/proprietar?preluat=1");
}
