"use server";

import { z } from "zod";
import { sql } from "@/lib/db";
import { audit, getCurrentUser } from "@/lib/auth";
import type { FormState } from "@/components/form";

const schema = z.object({
  listingId: z.uuid(),
  reason: z.enum(["agent", "comision", "frauda", "altul"]),
  details: z.string().trim().max(2000).optional(),
});

export async function reportListing(_: FormState, data: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Intră în cont ca să trimiți o raportare." };
  const parsed = schema.safeParse(Object.fromEntries(data));
  if (!parsed.success) return { error: "Alege motivul raportării." };
  const r = parsed.data;
  const [recent] = await sql`
    select 1 from reports where reporter_id = ${user.id} and listing_id = ${r.listingId}
      and created_at > now() - interval '1 day'`;
  if (recent) return { ok: "Am primit deja raportarea ta pentru acest anunț." };
  const [row] = await sql<{ id: string }[]>`
    insert into reports (listing_id, reporter_id, reason, details)
    values (${r.listingId}, ${user.id}, ${r.reason}, ${r.details || null}) returning id`;
  await audit(user.id, "raport.trimis", row.id, { listingId: r.listingId, reason: r.reason });
  return { ok: "Mulțumim. Un coleg verifică raportarea." };
}
