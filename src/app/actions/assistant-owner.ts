"use server";

import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { audit, requireUser } from "@/lib/auth";
import { getL } from "@/lib/locale";
import { FAQ_MAX_CHARS, faqProblems } from "@/lib/agent-rules";
import type { FormState } from "@/components/form";

/** Proprietarul pornește sau oprește răspunsurile automate pe un anunț și scrie ce știe asistentul. */
export async function saveListingAssistant(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser(["owner", "admin"]);
  const L = await getL();
  const listingId = String(data.get("listingId"));
  if (!/^[0-9a-f-]{36}$/.test(listingId)) return { error: L("Anunț inexistent.", "Listing not found.") };
  const enabled = data.get("enabled") === "on";
  const faq = String(data.get("faq") ?? "").trim();
  if (faq.length > FAQ_MAX_CHARS) return { error: L(`Notițele au maxim ${FAQ_MAX_CHARS} de caractere.`, `Notes can have at most ${FAQ_MAX_CHARS} characters.`) };
  const bad = faqProblems(faq);
  if (bad.length)
    return {
      error: L(
        `Notițele nu pot conține date de contact, cereri de bani sau limbaj de agenție (${bad.join(", ")}). Asistentul nu dă niciodată telefonul sau adresa.`,
        `Notes cannot contain contact details, money requests or agency wording (${bad.join(", ")}). The assistant never gives out your phone or address.`,
      ),
    };
  const [l] = await sql<{ id: string }[]>`
    select id from listings where id = ${listingId} and owner_id = ${user.id} and status <> 'removed'`;
  if (!l) return { error: L("Anunț inexistent.", "Listing not found.") };
  await sql`
    insert into listing_assistant (listing_id, enabled, faq, updated_at) values (${listingId}, ${enabled}, ${faq}, now())
    on conflict (listing_id) do update set enabled = excluded.enabled, faq = excluded.faq, updated_at = now()`;
  await audit(user.id, enabled ? "asistent.pornit" : "asistent.oprit", listingId);
  revalidatePath(`/proprietar/anunt/${listingId}/asistent`);
  return {
    ok: enabled
      ? L("Salvat. Asistentul răspunde de acum la întrebările repetitive și îți trimite restul.", "Saved. The assistant now answers repetitive questions and passes the rest on to you.")
      : L("Salvat. Asistentul e oprit; răspunzi tu la toate mesajele.", "Saved. The assistant is off; you answer every message yourself."),
  };
}
