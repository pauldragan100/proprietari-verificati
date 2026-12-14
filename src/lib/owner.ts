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
