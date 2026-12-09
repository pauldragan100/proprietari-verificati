"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sql } from "@/lib/db";
import { getSession } from "@/lib/session";
import { audit, roleForNewAccount } from "@/lib/auth";
import type { FormState } from "@/components/form";

const registerSchema = z.object({
  fullName: z.string().trim().min(3, "Scrie numele complet."),
  email: z.email("Adresa de e-mail nu e validă.").transform((e) => e.toLowerCase()),
  phone: z
    .string()
    .trim()
    .regex(/^(\+40|0)7\d{8}$/, "Telefonul trebuie să fie un număr de mobil românesc (07xxxxxxxx)."),
  password: z.string().min(10, "Parola trebuie să aibă minim 10 caractere."),
  role: z.enum(["owner", "buyer"]),
  terms: z.literal("on", { error: "Trebuie să accepți termenii și politica de confidențialitate." }),
});

export async function register(_: FormState, data: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse(Object.fromEntries(data));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { fullName, email, phone, password, role } = parsed.data;

  const [exists] = await sql`select 1 from users where email = ${email}`;
  if (exists) return { error: "Există deja un cont cu acest e-mail." };

  const hash = await bcrypt.hash(password, 12);
  const [u] = await sql<{ id: string; role: string }[]>`
    insert into users (email, password_hash, full_name, phone, role)
    values (${email}, ${hash}, ${fullName}, ${phone}, ${roleForNewAccount(email, role)})
    returning id, role`;
  await audit(u.id, "cont.creat", u.id, { role: u.role });

  const session = await getSession();
  session.userId = u.id;
  await session.save();
  redirect(u.role === "buyer" ? "/anunturi" : u.role === "admin" ? "/admin" : "/proprietar");
}

export async function login(_: FormState, data: FormData): Promise<FormState> {
  const email = String(data.get("email") ?? "").trim().toLowerCase();
  const password = String(data.get("password") ?? "");
  const [u] = await sql<{ id: string; passwordHash: string; role: string; status: string }[]>`
    select id, password_hash, role, status from users where email = ${email}`;
  const ok = u ? await bcrypt.compare(password, u.passwordHash) : await bcrypt.compare(password, "$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali");
  if (!u || !ok) return { error: "E-mail sau parolă greșită." };
  if (u.status !== "active") return { error: "Contul este suspendat. Scrie-ne dacă crezi că e o greșeală." };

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
