"use server";

import { z } from "zod";
import { sql } from "@/lib/db";
import { audit, getCurrentUser } from "@/lib/auth";
import type { FormState } from "@/components/form";
import { getL } from "@/lib/locale";

const schema = z.object({
  listingId: z.uuid(),
  reason: z.enum(["agent", "comision", "frauda", "altul"]),
  details: z.string().trim().max(2000).optional(),
});

export async function reportListing(_: FormState, data: FormData): Promise<FormState> {
  const L = await getL();
  const user = await getCurrentUser();
  if (!user) return { error: L("Intră în cont ca să trimiți o raportare.", "Log in to send a report.") };
  const parsed = schema.safeParse(Object.fromEntries(data));
  if (!parsed.success) return { error: L("Alege motivul raportării.", "Choose a reason for the report.") };
  const r = parsed.data;
  const [recent] = await sql`
    select 1 from reports where reporter_id = ${user.id} and listing_id = ${r.listingId}
      and created_at > now() - interval '1 day'`;
  if (recent) return { ok: L("Am primit deja raportarea ta pentru acest anunț.", "We have already received your report for this listing.") };
  const [row] = await sql<{ id: string }[]>`
    insert into reports (listing_id, reporter_id, reason, details)
    values (${r.listingId}, ${user.id}, ${r.reason}, ${r.details || null}) returning id`;
  await audit(user.id, "raport.trimis", row.id, { listingId: r.listingId, reason: r.reason });
  return { ok: L("Mulțumim. Un coleg verifică raportarea.", "Thank you. A colleague will look into it.") };
}
