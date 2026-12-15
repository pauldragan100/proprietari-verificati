"use server";

import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { audit, requireUser, revokeSessions, startSession } from "@/lib/auth";
import { clientIp, hit, limited } from "@/lib/rate-limit";
import { passwordProblem } from "@/lib/password-policy";
import { sendEmail, emailConfigured } from "@/lib/email";
import { getL } from "@/lib/locale";
import { makeL, type Locale } from "@/lib/i18n";
import type { FormState } from "@/components/form";

const SITE_URL = process.env.SITE_URL ?? "https://proprietari-verificati.onrender.com";
const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

/** Trimite pe e-mail un link de resetare (valabil o oră). Răspunsul e același dacă adresa există sau nu. */
export async function requestPasswordReset(_: FormState, data: FormData): Promise<FormState> {
  const L = await getL();
  const email = String(data.get("email") ?? "").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: L("Scrie adresa de e-mail a contului.", "Enter your account e-mail address.") };
  if (!emailConfigured())
    return {
      error: L(
        "Trimiterea e-mailurilor nu e încă activă pe site. Scrie-ne și te ajutăm să intri în cont.",
        "Sending e-mails is not active on the site yet. Write to us and we will help you log in.",
      ),
    };
  const done = {
    ok: L(
      "Dacă există un cont cu această adresă, ți-am trimis un link de resetare. Verifică și folderul Spam.",
      "If an account exists for this address, we have sent a reset link. Check your spam folder too.",
    ),
  };
  const ip = await clientIp();
  if (await limited("reset", [{ key: `ip:${ip}`, limit: 10 }], 60)) return done;
  await hit("reset", [`ip:${ip}`]);
  const [u] = await sql<{ id: string; fullName: string; locale: Locale; status: string }[]>`
    select id, full_name, locale, status from users where email = ${email}`;
  if (!u || u.status !== "active") return done;
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from password_resets where user_id = ${u.id} and created_at > now() - interval '1 hour'`;
  if (n >= 3) return done;

  const token = randomBytes(32).toString("base64url");
  await sql`insert into password_resets (token_hash, user_id, expires_at)
            values (${hashToken(token)}, ${u.id}, now() + interval '1 hour')`;
  const T = makeL(u.locale);
  await sendEmail({
    to: email,
    subject: T("Resetarea parolei", "Reset your password"),
    text: [
      T(`Bună, ${u.fullName.split(" ")[0]}!`, `Hi ${u.fullName.split(" ")[0]},`),
      "",
      T("Ca să alegi o parolă nouă, deschide linkul de mai jos (valabil o oră):", "To choose a new password, open the link below (valid for one hour):"),
      `${SITE_URL}/cont/parola-noua?token=${token}`,
      "",
      T("Dacă nu ai cerut tu resetarea, ignoră acest e-mail.", "If you did not ask for this, ignore this e-mail."),
    ].join("\n"),
  });
  await audit(u.id, "parola.resetare_ceruta", u.id);
  return done;
}

/** Setează parola nouă din linkul primit pe e-mail și intră în cont. */
export async function resetPassword(_: FormState, data: FormData): Promise<FormState> {
  const L = await getL();
  const token = String(data.get("token") ?? "");
  const pw = String(data.get("password") ?? "");
  const pwErr = await passwordProblem(pw, L);
  if (pwErr) return { error: pwErr };
  const [r] = await sql<{ userId: string }[]>`
    update password_resets set used_at = now()
    where token_hash = ${hashToken(token)} and used_at is null and expires_at > now()
    returning user_id`;
  if (!r) return { error: L("Linkul a expirat sau a fost deja folosit. Cere unul nou.", "This link has expired or was already used. Ask for a new one.") };
  await sql`update users set password_hash = ${await bcrypt.hash(pw, 12)} where id = ${r.userId}`;
  // Parola nouă scoate contul de pe toate celelalte dispozitive (PV-07). Linkul vine pe e-mail, deci adresa e confirmată.
  await sql`update users set email_verified_at = coalesce(email_verified_at, now()) where id = ${r.userId}`;
  await revokeSessions(r.userId);
  await audit(r.userId, "parola.resetata", r.userId);
  const [{ totp }] = await sql<{ totp: boolean }[]>`select totp_enabled_at is not null as totp from users where id = ${r.userId}`;
  if (totp) redirect("/cont/autentificare");
  await startSession(r.userId);
  redirect("/");
}

/** Schimbarea parolei din cont, cu parola actuală. */
export async function changePassword(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser();
  const L = await getL();
  const current = String(data.get("current") ?? "");
  const pw = String(data.get("password") ?? "");
  if (await limited("change-pw", [{ key: `user:${user.id}`, limit: 5 }])) return { error: L("Prea multe încercări. Așteaptă 15 minute.", "Too many attempts. Wait 15 minutes.") };
  const pwErr = await passwordProblem(pw, L, [user.email.split("@")[0], ...user.fullName.split(/\s+/)]);
  if (pwErr) return { error: pwErr };
  const [u] = await sql<{ passwordHash: string }[]>`select password_hash from users where id = ${user.id}`;
  if (!u || !(await bcrypt.compare(current, u.passwordHash))) {
    await hit("change-pw", [`user:${user.id}`]);
    return { error: L("Parola actuală nu e corectă.", "Your current password is not correct.") };
  }
  await sql`update users set password_hash = ${await bcrypt.hash(pw, 12)} where id = ${user.id}`;
  // Celelalte dispozitive ies din cont; sesiunea curentă rămâne (PV-07).
  await revokeSessions(user.id);
  await startSession(user.id);
  await audit(user.id, "parola.schimbata", user.id);
  return { ok: L("Parola a fost schimbată.", "Your password has been changed.") };
}
