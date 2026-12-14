"use server";

import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { audit, getCurrentUser, requireUser } from "@/lib/auth";
import { isMode } from "@/lib/text";
import { BUCURESTI, isCounty, isSector } from "@/lib/ro-geo";
import { getL } from "@/lib/locale";
import type { FormState } from "@/components/form";

const MAX_ALERTS = 10;
const num = (v: FormDataEntryValue | null) => (typeof v === "string" && /^\d+$/.test(v) ? Number(v) : null);

/** Salvează filtrele căutării curente ca alertă pe e-mail. */
export async function createAlert(_: FormState, data: FormData): Promise<FormState> {
  const L = await getL();
  const user = await getCurrentUser();
  if (!user) return { error: L("Intră în cont ca să primești anunțurile noi pe e-mail.", "Log in to get new listings by e-mail.") };
  const mode = isMode(data.get("mode")) ? (data.get("mode") as string) : "vanzare";
  const countyRaw = data.get("judet");
  const county = isCounty(countyRaw) ? countyRaw : null;
  const sectorRaw = data.get("zona");
  const sector = county === BUCURESTI && isSector(sectorRaw) ? sectorRaw : null;
  const rooms = num(data.get("camere"));
  const maxPrice = num(data.get("pretMax"));
  const q = String(data.get("q") ?? "").trim().slice(0, 60) || null;

  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from search_alerts where user_id = ${user.id} and active`;
  if (n >= MAX_ALERTS)
    return { error: L(`Poți avea maxim ${MAX_ALERTS} alerte. Șterge una din pagina Alerte.`, `You can have at most ${MAX_ALERTS} alerts. Remove one on the Alerts page.`) };
  const [dup] = await sql`
    select 1 from search_alerts where user_id = ${user.id} and active and mode = ${mode}
      and county is not distinct from ${county} and sector is not distinct from ${sector}
      and rooms is not distinct from ${rooms} and max_price is not distinct from ${maxPrice} and q is not distinct from ${q}`;
  if (dup) return { ok: L(`Ai deja această alertă. Primești anunțurile noi pe ${user.email}.`, `You already have this alert. New listings go to ${user.email}.`) };

  await sql`insert into search_alerts (user_id, mode, county, sector, rooms, max_price, q)
            values (${user.id}, ${mode}, ${county}, ${sector}, ${rooms}, ${maxPrice}, ${q})`;
  await audit(user.id, "alerta.creata", user.id);
  revalidatePath("/alerte");
  return { ok: L(`Gata! Primești pe ${user.email} anunțurile noi care se potrivesc.`, `Done! Matching new listings will be sent to ${user.email}.`) };
}

export async function deleteAlert(data: FormData) {
  const user = await requireUser();
  await sql`update search_alerts set active = false where id = ${String(data.get("id"))} and user_id = ${user.id}`;
  revalidatePath("/alerte");
}
