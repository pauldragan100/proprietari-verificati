"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sql } from "@/lib/db";
import { getSession } from "@/lib/session";
import { audit, roleForNewAccount } from "@/lib/auth";
import type { FormState } from "@/components/form";
import { getL, getLocale } from "@/lib/locale";
import { makeL, type Translate } from "@/lib/i18n";

const registerSchema = (L: Translate) =>
  z.object({
    fullName: z.string().trim().min(3, L("Scrie numele complet.", "Write your full name.")),
    email: z.email(L("Adresa de e-mail nu e validă.", "The e-mail address is not valid.")).transform((e) => e.toLowerCase()),
    phone: z
      .string()
      .trim()
      .regex(/^(\+40|0)7\d{8}$/, L("Telefonul trebuie să fie un număr de mobil românesc (07xxxxxxxx).", "The phone must be a Romanian mobile number (07xxxxxxxx).")),
    password: z.string().min(10, L("Parola trebuie să aibă minim 10 caractere.", "The password needs at least 10 characters.")),
    role: z.enum(["owner", "buyer"]),
    terms: z.literal("on", { error: L("Trebuie să accepți termenii și politica de confidențialitate.", "You need to accept the terms and the privacy policy.") }),
  });

export async function register(_: FormState, data: FormData): Promise<FormState> {
  const locale = await getLocale();
  const L = makeL(locale);
  const parsed = registerSchema(L).safeParse(Object.fromEntries(data));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { fullName, email, phone, password, role } = parsed.data;

  const [exists] = await sql`select 1 from users where email = ${email}`;
  if (exists) return { error: L("Există deja un cont cu acest e-mail.", "An account with this e-mail already exists.") };

  const hash = await bcrypt.hash(password, 12);
  const [u] = await sql<{ id: string; role: string }[]>`
    insert into users (email, password_hash, full_name, phone, role, locale)
    values (${email}, ${hash}, ${fullName}, ${phone}, ${roleForNewAccount(email, role)}, ${locale})
    returning id, role`;
  await audit(u.id, "cont.creat", u.id, { role: u.role });

  const session = await getSession();
  session.userId = u.id;
  await session.save();
  redirect(u.role === "buyer" ? "/anunturi" : u.role === "admin" ? "/admin" : "/proprietar");
}

export async function login(_: FormState, data: FormData): Promise<FormState> {
  const L = await getL();
  const email = String(data.get("email") ?? "").trim().toLowerCase();
  const password = String(data.get("password") ?? "");
  const [u] = await sql<{ id: string; passwordHash: string; role: string; status: string }[]>`
    select id, password_hash, role, status from users where email = ${email}`;
  const ok = u ? await bcrypt.compare(password, u.passwordHash) : await bcrypt.compare(password, "$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali");
  if (!u || !ok) return { error: L("E-mail sau parolă greșită.", "Wrong e-mail or password.") };
  if (u.status !== "active") return { error: L("Contul este suspendat. Scrie-ne dacă crezi că e o greșeală.", "This account is suspended. Write to us if you think this is a mistake.") };

  const session = await getSession();
  session.userId = u.id;
  await session.save();
  const next = String(data.get("next") ?? "");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : u.role === "buyer" ? "/anunturi" : u.role === "admin" ? "/admin" : "/proprietar");
}

export async function logout() {
  const session = await getSession();
  session.destroy();
  redirect("/");
}
