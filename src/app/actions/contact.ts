"use server";

import { z } from "zod";
import { sql } from "@/lib/db";
import { audit, getCurrentUser } from "@/lib/auth";
import { clientIp, hit, limited } from "@/lib/rate-limit";
import { getL } from "@/lib/locale";
import type { FormState } from "@/components/form";

/** Formularul de contact: întrebări, cereri GDPR, contestații și sesizări de fraudă (PV-37). */
export async function sendContact(_: FormState, data: FormData): Promise<FormState> {
  const L = await getL();
  const ip = await clientIp();
  if (await limited("contact", [{ key: `ip:${ip}`, limit: 5 }], 60))
    return { error: L("Ai trimis deja mai multe mesaje. Încearcă peste o oră.", "You have already sent several messages. Try again in an hour.") };
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(120),
      email: z.email().max(200),
      kind: z.enum(["general", "gdpr", "contestatie", "frauda"]),
      body: z.string().trim().min(10).max(5000),
    })
    .safeParse(Object.fromEntries(data));
  if (!parsed.success) return { error: L("Completează numele, e-mailul și un mesaj de cel puțin 10 caractere.", "Fill in your name, e-mail and a message of at least 10 characters.") };
  if (data.get("website")) return { ok: L("Mulțumim!", "Thank you!") }; // capcană pentru roboți
  await hit("contact", [`ip:${ip}`]);
  const user = await getCurrentUser();
  const p = parsed.data;
  const [row] = await sql<{ id: string }[]>`
    insert into contact_requests (user_id, name, email, kind, body) values (${user?.id ?? null}, ${p.name}, ${p.email.toLowerCase()}, ${p.kind}, ${p.body})
    returning id`;
  await audit(user?.id ?? null, "contact.trimis", row.id, { kind: p.kind });
  return {
    ok: L(
      "Am primit mesajul. Îți răspundem pe e-mail; la cererile GDPR, în cel mult 30 de zile.",
      "We got your message. We will reply by e-mail; for GDPR requests, within 30 days at most.",
    ),
  };
}
