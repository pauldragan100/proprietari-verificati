import "server-only";
import { sql } from "./db";
import { agencySignals, contactSignals, paymentSignals } from "./text";

/** Semnalele textului unui anunț (PV-09, PV-25): nu blochează, trimit anunțul la un om. */
export function textFlags(title: string, description: string): string[] {
  const t = `${title}\n${description}`;
  const flags: string[] = [];
  const a = agencySignals(t);
  if (a.length) flags.push(`limbaj de agenție: ${a.join(", ")}`);
  const p = paymentSignals(t);
  if (p.length) flags.push(`plăți în text: ${p.join(", ")}`);
  const c = contactSignals(t);
  if (c.length) flags.push(`contact în text: ${c.join(", ")}`);
  return flags;
}

/** Prețul pe m² sub 60% din mediana anunțurilor publicate din același județ și mod (minim 5 anunțuri). */
export async function priceAnomaly(listingId: string): Promise<string | null> {
  const [r] = await sql<{ ppm: number; median: number | null; n: number }[]>`
    with me as (
      select l.price_eur / nullif(l.area_m2, 0) as ppm, l.mode, p.county
      from listings l join properties p on p.id = l.property_id where l.id = ${listingId}
    )
    select me.ppm::float as ppm,
           (select percentile_cont(0.5) within group (order by l.price_eur / nullif(l.area_m2, 0))
              from listings l join properties p on p.id = l.property_id
              where l.status = 'published' and l.mode = me.mode and p.county = me.county and l.id <> ${listingId})::float as median,
           (select count(*)::int from listings l join properties p on p.id = l.property_id
              where l.status = 'published' and l.mode = me.mode and p.county = me.county and l.id <> ${listingId}) as n
    from me`;
  if (!r || !r.median || r.n < 5) return null;
  return r.ppm < 0.6 * r.median ? `preț sub 60% din mediana zonei (${Math.round(r.ppm)} vs ${Math.round(r.median)} €/m²)` : null;
}

/**
 * Motivul pentru care anunțul trebuie văzut de un om înainte de publicare, sau null.
 * Primul anunț al fiecărui cont trece mereu prin aprobare.
 */
export async function reviewReason(listingId: string, ownerId: string): Promise<string | null> {
  const [l] = await sql<{ flags: string[]; approvedAt: Date | null }[]>`select flags, approved_at from listings where id = ${listingId}`;
  const reasons: string[] = [];
  if (l.flags.length) reasons.push(...l.flags);
  const anomaly = await priceAnomaly(listingId);
  if (anomaly) reasons.push(anomaly);
  if (!l.approvedAt) {
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from listings where owner_id = ${ownerId} and approved_at is not null`;
    if (n === 0) reasons.push("primul anunț al contului");
  }
  return reasons.length ? reasons.join("; ") : null;
}
