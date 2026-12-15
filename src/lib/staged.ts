import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { sql } from "./db";
import { audit } from "./auth";
import { canPublishFor } from "./owner";
import { MAX_ACTIVE_LISTINGS } from "./text";
import type { ExtraFields } from "./listing-facts";
import { fold } from "./listings";

export const newClaimToken = () => randomBytes(24).toString("base64url");
export const tokenHash = (t: string) => createHash("sha256").update(t).digest("hex");
export const validTokenShape = (t: unknown): t is string => typeof t === "string" && /^[A-Za-z0-9_-]{32}$/.test(t);

export type StagedRow = {
  id: string;
  status: "draft" | "invited" | "claimed" | "cancelled";
  sourceUrl: string | null;
  importNote: string | null;
  ownerName: string | null;
  ownerPhone: string | null;
  ownerEmail: string | null;
  consentOn: Date | null;
  consentMethod: string | null;
  consentNote: string | null;
  kind: "apartament" | "casa";
  county: string | null;
  locality: string | null;
  sector: string | null;
  address: string | null;
  cfNumber: string | null;
  cfUat: string | null;
  mode: "vanzare" | "inchiriere";
  title: string | null;
  description: string | null;
  priceEur: number | null;
  rooms: number | null;
  areaM2: string | null;
  floor: string | null;
  yearBuilt: number | null;
  extractFilename: string | null;
  hasExtract: boolean;
  tokenExpiresAt: Date | null;
  invitedAt: Date | null;
  claimedBy: string | null;
  claimedAt: Date | null;
  listingId: string | null;
  createdAt: Date;
  updatedAt: Date;
  portal: string | null;
  extractedAt: Date | null;
  extractStatus: "ok" | "partial" | "blocked" | "error" | "text" | "manual" | null;
  extra: ExtraFields;
};

const COLS_S = sql`s.id, s.status, s.source_url, s.import_note, s.owner_name, s.owner_phone, s.owner_email, s.consent_on, s.consent_method, s.consent_note,
  s.kind, s.county, s.locality, s.sector, s.address, s.cf_number, s.cf_uat, s.mode, s.title, s.description, s.price_eur, s.rooms, s.area_m2, s.floor, s.year_built,
  s.extract_filename, s.extract_data is not null as has_extract, s.token_expires_at, s.invited_at, s.claimed_by, s.claimed_at, s.listing_id, s.created_at, s.updated_at,
  s.portal, s.extracted_at, s.extract_status, s.extra`;

const COLS = sql`id, status, source_url, import_note, owner_name, owner_phone, owner_email, consent_on, consent_method, consent_note,
  kind, county, locality, sector, address, cf_number, cf_uat, mode, title, description, price_eur, rooms, area_m2, floor, year_built,
  extract_filename, extract_data is not null as has_extract, token_expires_at, invited_at, claimed_by, claimed_at, listing_id, created_at, updated_at,
  portal, extracted_at, extract_status, extra`;

export async function getStaged(id: string): Promise<StagedRow | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const [r] = await sql<StagedRow[]>`select ${COLS} from staged_listings where id = ${id}`;
  return r ?? null;
}

/** Anunțul pregătit la care duce un link de revendicare valabil (trimis, neexpirat). */
export async function stagedByToken(token: string): Promise<StagedRow | null> {
  if (!validTokenShape(token)) return null;
  const [r] = await sql<StagedRow[]>`
    select ${COLS} from staged_listings
    where token_hash = ${tokenHash(token)} and status = 'invited' and (token_expires_at is null or token_expires_at > now())`;
  return r ?? null;
}

export async function stagedPhotos(id: string): Promise<{ id: string; sourceUrl: string | null }[]> {
  return sql<{ id: string; sourceUrl: string | null }[]>`select id, source_url from staged_photos where staged_id = ${id} order by position, created_at`;
}

/**
 * Când proprietarul devine verificat (identitate + extras CF aprobate):
 * - anunțul publicat de echipă și preluat de el pierde eticheta „în curs de verificare”;
 * - ciorna pregătită de echipă intră singură în coada de aprobare.
 * Se cheamă după fiecare aprobare de identitate sau de extras.
 */
export async function onOwnerVerified(userId: string) {
  const rows = await sql<{ id: string; propertyId: string; mode: string; flags: string[]; status: string; awaitingOwner: boolean }[]>`
    select id, property_id, mode, flags, status, awaiting_owner from listings
    where owner_id = ${userId} and (awaiting_owner or (status = 'draft' and publish_when_verified))`;
  for (const d of rows) {
    if (!(await canPublishFor(userId, d.propertyId)).ok) continue;
    if (d.awaitingOwner) {
      await sql`update listings set awaiting_owner = false, updated_at = now() where id = ${d.id}`;
      await audit(null, "anunt.proprietar_verificat", d.id);
      continue;
    }
    const [{ active }] = await sql<{ active: number }[]>`
      select count(*)::int as active from listings where owner_id = ${userId} and status in ('published', 'pending_review')`;
    if (active >= MAX_ACTIVE_LISTINGS) continue;
    const [twin] = await sql`
      select 1 from listings where property_id = ${d.propertyId} and mode = ${d.mode} and status in ('published', 'pending_review') and id <> ${d.id}`;
    if (twin) continue;
    const why = ["pregătit de echipă (proprietar verificat acum)", ...d.flags].join("; ");
    await sql`update listings set status = 'pending_review', publish_when_verified = false, review_reason = ${why}, updated_at = now()
              where id = ${d.id} and status = 'draft'`;
    await audit(null, "anunt.trimis_la_aprobare", d.id, { motiv: why });
  }
}

/** Închide anunțurile pregătite și neconfirmate mai vechi de STAGED_EXPIRE_DAYS (dacă e setată). Rulează din cron. */
export async function expireStaged(days: number | null): Promise<number> {
  if (!days) return 0;
  const rows = await sql<{ id: string }[]>`
    update staged_listings set status = 'cancelled', token_hash = null, extract_data = null, owner_phone = null, owner_email = null,
      import_note = concat_ws(' · ', import_note, 'închis automat: neconfirmat în ' || ${days}::int || ' zile'), updated_at = now()
    where status in ('draft', 'invited') and coalesce(invited_at, created_at) < now() - make_interval(days => ${days}::int)
    returning id`;
  if (rows.length) {
    const ids = rows.map((r) => r.id);
    await sql`delete from staged_photos where staged_id = any(${ids})`;
    // Anunțul publicat de echipă și nepreluat de proprietar se scoate de pe site.
    await sql`update listings set status = 'removed', updated_at = now()
              where awaiting_owner and id in (select listing_id from staged_listings where id = any(${ids}) and claimed_at is null)`;
  }
  for (const r of rows) await audit(null, "pregatit.expirat", r.id);
  return rows.length;
}

export type Duplicate = { why: string; title: string | null; href: string };

/**
 * Anunțuri care par a fi aceeași locuință: același link, aceeași adresă, aceleași caracteristici și preț apropiat,
 * sau poze aproape identice (dHash, ca la detecția pozelor furate).
 */
export async function stagedDuplicates(s: StagedRow): Promise<Duplicate[]> {
  const out: Duplicate[] = [];
  if (s.sourceUrl) {
    const rows = await sql<{ id: string; title: string | null }[]>`
      select id, title from staged_listings where source_url = ${s.sourceUrl} and id <> ${s.id} and status <> 'cancelled' limit 5`;
    out.push(...rows.map((r) => ({ why: "același link", title: r.title, href: `/admin/pentru-proprietar/${r.id}` })));
  }
  if (s.address && s.address.trim().length >= 8) {
    const rows = await sql<{ id: string; title: string | null; kind: string }[]>`
      select s2.id, s2.title, 'pregatit' as kind from staged_listings s2
      where s2.id <> ${s.id} and s2.status <> 'cancelled' and pv_fold(regexp_replace(s2.address, '\s+', ' ', 'g')) = pv_fold(regexp_replace(${s.address}, '\s+', ' ', 'g'))
      union all
      select l.id, l.title, 'anunt' from listings l join properties p on p.id = l.property_id
      where l.status <> 'removed' and l.id is distinct from ${s.listingId} and pv_fold(regexp_replace(p.address, '\s+', ' ', 'g')) = pv_fold(regexp_replace(${s.address}, '\s+', ' ', 'g'))
      limit 5`;
    out.push(...rows.map((r) => ({ why: "aceeași adresă", title: r.title, href: r.kind === "anunt" ? `/anunturi/${r.id}` : `/admin/pentru-proprietar/${r.id}` })));
  }
  if (s.county && s.rooms && s.areaM2 && s.priceEur) {
    const rows = await sql<{ id: string; title: string }[]>`
      select l.id, l.title from listings l join properties p on p.id = l.property_id
      where l.status in ('published', 'pending_review', 'paused') and l.id is distinct from ${s.listingId}
        and p.county = ${s.county} and l.mode = ${s.mode} and l.rooms = ${s.rooms}
        and abs(l.area_m2 - ${Number(s.areaM2)}) <= 2 and abs(l.price_eur - ${s.priceEur}) <= ${s.priceEur} * 0.05
        and coalesce(p.sector, '') = coalesce(${s.sector}::text, '')
      limit 5`;
    out.push(...rows.map((r) => ({ why: "aceleași camere și suprafață, preț apropiat", title: r.title, href: `/anunturi/${r.id}` })));
  }
  const photoRows = await sql<{ id: string; title: string }[]>`
    select distinct l.id, l.title from staged_photos sp
    join listing_photos ph on ph.dhash is not null and sp.dhash is not null and bit_count(ph.dhash # sp.dhash) <= 8
    join listings l on l.id = ph.listing_id
    where sp.staged_id = ${s.id} and l.status <> 'removed' and l.id is distinct from ${s.listingId}
    limit 5`;
  out.push(...photoRows.map((r) => ({ why: "poze aproape identice", title: r.title, href: `/anunturi/${r.id}` })));
  const seen = new Set<string>();
  return out.filter((d) => (seen.has(d.href) ? false : (seen.add(d.href), true)));
}

export type StagedFilters = { q?: string; county?: string; kind?: string; minPrice?: number; maxPrice?: number; status?: string };

export function stagedFiltersFrom(sp: Record<string, string | string[] | undefined>): StagedFilters {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const n = (k: string) => (Number(one(k)) > 0 ? Number(one(k)) : undefined);
  return {
    q: one("q").slice(0, 100) || undefined,
    county: one("judet") || undefined,
    kind: ["apartament", "casa"].includes(one("tip")) ? one("tip") : undefined,
    minPrice: n("min"),
    maxPrice: n("max"),
    status: ["draft", "invited", "claimed", "cancelled"].includes(one("status")) ? one("status") : undefined,
  };
}

export type StagedListRow = StagedRow & { listingStatus: string | null; awaitingOwner: boolean | null; photoCount: number };

/** Istoricul anunțurilor pregătite, cu căutare (titlu, adresă, nume, telefon, link) și filtre. */
export async function searchStaged(f: StagedFilters, limit = 300): Promise<StagedListRow[]> {
  const words = (f.q ?? "").replace(/[%_\\]/g, "").split(/\s+/).filter((w) => w.length >= 2).slice(0, 5);
  const digits = (f.q ?? "").replace(/\D/g, "");
  return sql<StagedListRow[]>`
    select ${COLS_S}, l.status as listing_status, l.awaiting_owner,
           (select count(*)::int from staged_photos ph where ph.staged_id = s.id) as photo_count
    from staged_listings s left join listings l on l.id = s.listing_id
    where true
      ${f.county ? sql`and s.county = ${f.county}` : sql``}
      ${f.kind ? sql`and s.kind = ${f.kind}` : sql``}
      ${f.minPrice ? sql`and s.price_eur >= ${f.minPrice}` : sql``}
      ${f.maxPrice ? sql`and s.price_eur <= ${f.maxPrice}` : sql``}
      ${f.status ? sql`and s.status = ${f.status}` : sql``}
      ${digits.length >= 6 ? sql`and regexp_replace(coalesce(s.owner_phone, ''), '\\D', '', 'g') like ${"%" + digits.slice(-9) + "%"}` : words.reduce(
        (acc, w) => sql`${acc} and pv_fold(concat_ws(' ', s.title, s.address, s.owner_name, s.source_url, s.locality, s.sector, s.county, s.extra->>'neighborhood', s.extra->>'agencyName')) like ${"%" + fold(w) + "%"}`,
        sql``,
      )}
    order by (s.status in ('draft', 'invited')) desc, s.updated_at desc
    limit ${limit}`;
}
