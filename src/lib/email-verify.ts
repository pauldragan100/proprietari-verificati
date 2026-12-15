import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { sql } from "./db";
import { audit } from "./auth";
import { emailConfigured, sendEmail } from "./email";
import { makeL, type Locale } from "./i18n";

const SITE_URL = process.env.SITE_URL ?? "https://proprietari-verificati.onrender.com";
const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

/** Trimite linkul de confirmare a adresei de e-mail (valabil 48 de ore). */
export async function sendEmailConfirmation(userId: string, email: string, name: string, locale: Locale) {
  if (!emailConfigured()) return;
  const token = randomBytes(32).toString("base64url");
  await sql`insert into email_verifications (token_hash, user_id, expires_at) values (${hashToken(token)}, ${userId}, now() + interval '48 hours')`;
  const T = makeL(locale);
  await sendEmail({
    to: email,
    subject: T("Confirmă adresa de e-mail", "Confirm your e-mail address"),
    text: [
      T(`Bună, ${name.split(" ")[0]}!`, `Hi ${name.split(" ")[0]},`),
      "",
      T("Ca să confirmi adresa și să poți trimite mesaje sau programa vizionări, deschide linkul (valabil 48 de ore):", "To confirm your address and be able to send messages or book viewings, open this link (valid for 48 hours):"),
      `${SITE_URL}/cont/confirmare-email?token=${token}`,
      "",
      T("Dacă nu ai creat tu contul, ignoră acest e-mail.", "If you did not create this account, ignore this e-mail."),
    ].join("\n"),
  });
}

/** Folosit de pagina /cont/confirmare-email. */
export async function confirmEmailToken(token: string): Promise<boolean> {
  const [r] = await sql<{ userId: string }[]>`
    update email_verifications set used_at = now()
    where token_hash = ${hashToken(token)} and used_at is null and expires_at > now()
    returning user_id`;
  if (!r) return false;
  await sql`update users set email_verified_at = coalesce(email_verified_at, now()) where id = ${r.userId}`;
  await audit(r.userId, "email.confirmat", r.userId);
  return true;
}
