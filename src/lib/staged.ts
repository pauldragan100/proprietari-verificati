import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { sql } from "./db";
import { audit } from "./auth";
import { canPublishFor } from "./owner";
import { MAX_ACTIVE_LISTINGS } from "./text";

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
};

const COLS = sql`id, status, source_url, import_note, owner_name, owner_phone, owner_email, consent_on, consent_method, consent_note,
  kind, county, locality, sector, address, cf_number, cf_uat, mode, title, description, price_eur, rooms, area_m2, floor, year_built,
  extract_filename, extract_data is not null as has_extract, token_expires_at, invited_at, claimed_by, claimed_at, listing_id, created_at, updated_at`;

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
