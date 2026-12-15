import "server-only";
import { sql } from "./db";

export type IdentityCheck = { id: string; status: "pending" | "approved" | "declined"; verifiedName: string | null; note: string | null; createdAt: Date };
export type PropertyRow = {
  id: string;
  kind: string;
  address: string;
  county: string;
  locality: string | null;
  sector: string | null;
  cfNumber: string;
  checkId: string | null;
  checkStatus: string | null;
  checkFlags: string[] | null;
  decisionReason: string | null;
};
export type ListingRow = {
  id: string;
  propertyId: string;
  title: string;
  mode: "vanzare" | "inchiriere";
  priceEur: number;
  rooms: number;
  areaM2: string;
  status: string;
  flags: string[];
  photoCount: number;
  coverId: string | null;
};

export async function latestIdentity(userId: string): Promise<IdentityCheck | null> {
  const [r] = await sql<IdentityCheck[]>`
    select id, status, verified_name, note, created_at from identity_checks
    where user_id = ${userId} order by created_at desc limit 1`;
  return r ?? null;
}

export async function ownerProperties(userId: string): Promise<PropertyRow[]> {
  return sql<PropertyRow[]>`
    select p.id, p.kind, p.address, p.county, p.locality, p.sector, p.cf_number,
           c.id as check_id, c.status as check_status, c.ai_flags as check_flags, c.decision_reason
    from properties p
    left join lateral (
      select * from ownership_checks oc where oc.property_id = p.id order by oc.created_at desc limit 1
    ) c on true
    where p.owner_id = ${userId}
    order by p.created_at desc`;
}

export async function ownerListings(userId: string): Promise<ListingRow[]> {
  return sql<ListingRow[]>`
    select l.id, l.property_id, l.title, l.mode, l.price_eur, l.rooms, l.area_m2, l.status, l.flags,
           (select count(*)::int from listing_photos ph where ph.listing_id = l.id) as photo_count,
           (select ph.id from listing_photos ph where ph.listing_id = l.id order by position limit 1) as cover_id
    from listings l
    where l.owner_id = ${userId} and l.status <> 'removed'
    order by l.created_at desc`;
}

/** Proprietatea e verificată pentru acest proprietar (identitate + extras CF aprobate)? */
export async function canPublishFor(userId: string, propertyId: string): Promise<{ ok: boolean; why?: "identity" | "property" }> {
  const id = await latestIdentity(userId);
  if (id?.status !== "approved") return { ok: false, why: "identity" };
  const [c] = await sql<{ status: string }[]>`
    select oc.status from ownership_checks oc
    join properties p on p.id = oc.property_id
    where p.id = ${propertyId} and p.owner_id = ${userId}
    order by oc.created_at desc limit 1`;
  if (c?.status !== "approved") return { ok: false, why: "property" };
  return { ok: true };
}

/** Numărul cărții funciare fără spații, cu litere mari: „123456-c1-u5 ” → „123456-C1-U5”. */
export const cfKey = (cf: string) => cf.toUpperCase().replace(/\s/g, "");

export type OwnershipConflicts = {
  /** Alte conturi care au declarat aceeași carte funciară (același județ). */
  sameCf: { fullName: string; email: string; status: string | null }[];
  /** Câte cazuri ale altor conturi au folosit exact același PDF. */
  sameDocument: number;
  /** Apariții ale aceluiași CF sau PDF la conturi deja șterse (doar amprente, fără nume). */
  deletedAccounts: number;
};

/**
 * Semnale de impersonare pentru un caz: același CF sau același document la alt cont.
 * Extrasul CF „pentru informare” îl poate cere oricine, deci un al doilea cont pe același CF e suspect.
 */
export async function ownershipConflicts(checkId: string): Promise<OwnershipConflicts> {
  const [c] = await sql<{ userId: string; cfNumber: string; county: string; documentSha256: string | null }[]>`
    select oc.user_id, p.cf_number, p.county, oc.document_sha256
    from ownership_checks oc join properties p on p.id = oc.property_id where oc.id = ${checkId}`;
  if (!c) return { sameCf: [], sameDocument: 0, deletedAccounts: 0 };
  const [sameCf, [{ n }], [{ d }]] = await Promise.all([
    sql<{ fullName: string; email: string; status: string | null }[]>`
      select u.full_name, u.email, lc.status
      from properties p join users u on u.id = p.owner_id
      left join lateral (select status from ownership_checks x where x.property_id = p.id order by x.created_at desc limit 1) lc on true
      where upper(regexp_replace(p.cf_number, '\\s', '', 'g')) = ${cfKey(c.cfNumber)} and p.county = ${c.county}
        and p.owner_id <> ${c.userId}`,
    c.documentSha256
      ? sql<{ n: number }[]>`select count(*)::int as n from ownership_checks where document_sha256 = ${c.documentSha256} and user_id <> ${c.userId}`
      : Promise.resolve([{ n: 0 }]),
    sql<{ d: number }[]>`
      select count(*)::int as d from fraud_fingerprints
      where (cf_key = ${cfKey(c.cfNumber)} and county = ${c.county}) or (document_sha256 is not null and document_sha256 = ${c.documentSha256})`,
  ]);
  return { sameCf: [...sameCf], sameDocument: n, deletedAccounts: d };
}

export const hasConflicts = (c: OwnershipConflicts) => c.sameCf.length > 0 || c.sameDocument > 0 || c.deletedAccounts > 0;
