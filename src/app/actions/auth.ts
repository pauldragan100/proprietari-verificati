"use server";

import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sql } from "@/lib/db";
import { getSession } from "@/lib/session";
import { audit, getCurrentUser, requireUser, revokeSessions, roleForNewAccount, startSession } from "@/lib/auth";
import type { FormState } from "@/components/form";
import { getL, getLocale } from "@/lib/locale";
import { makeL, type Locale, type Translate } from "@/lib/i18n";
import { clearHits, clientIp, hit, limited } from "@/lib/rate-limit";
import { passwordProblem } from "@/lib/password-policy";
import { safePath } from "@/lib/safe-path";
import { emailConfigured, sendEmail } from "@/lib/email";
import { verifyTotp } from "@/lib/totp";
import { sendEmailConfirmation } from "@/lib/email-verify";
import { isDisposableEmail } from "@/lib/text";

const SITE_URL = process.env.SITE_URL ?? "https://proprietari-verificati.onrender.com";
const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

const registerSchema = (L: Translate) =>
  z.object({
    fullName: z.string().trim().min(3, L("Scrie numele complet.", "Write your full name.")).max(120),
    email: z.email(L("Adresa de e-mail nu e validă.", "The e-mail address is not valid.")).max(200).transform((e) => e.toLowerCase()),
    phone: z
      .string()
      .trim()
      .regex(/^(\+40|0)7\d{8}$/, L("Telefonul trebuie să fie un număr de mobil românesc (07xxxxxxxx).", "The phone must be a Romanian mobile number (07xxxxxxxx).")),
    password: z.string(),
    role: z.enum(["owner", "buyer"]),
    terms: z.literal("on", { error: L("Trebuie să accepți termenii și politica de confidențialitate.", "You need to accept the terms and the privacy policy.") }),
  });

const tooManyMsg = (L: Translate) =>
  L("Prea multe încercări. Așteaptă 15 minute și încearcă din nou.", "Too many attempts. Wait 15 minutes and try again.");

export async function register(_: FormState, data: FormData): Promise<FormState> {
  const locale = await getLocale();
  const L = makeL(locale);
  const ip = await clientIp();
  if (await limited("register", [{ key: `ip:${ip}`, limit: 10 }], 60)) return { error: tooManyMsg(L) };
  await hit("register", [`ip:${ip}`]);

  const parsed = registerSchema(L).safeParse(Object.fromEntries(data));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { fullName, email, phone, password, role } = parsed.data;
  if (isDisposableEmail(email)) return { error: L("Folosește o adresă de e-mail permanentă, nu una temporară.", "Please use a permanent e-mail address, not a temporary one.") };
  const pwErr = await passwordProblem(password, L, [email.split("@")[0], ...fullName.split(/\s+/)]);
  if (pwErr) return { error: pwErr };

  const [exists] = await sql<{ id: string; fullName: string; locale: Locale }[]>`select id, full_name, locale from users where email = ${email}`;
  if (exists) {
    // Cu e-mailul activ nu spunem dacă adresa are deja cont (PV-20): îi scriem titularului.
    if (emailConfigured()) {
      const T = makeL(exists.locale);
      await sendEmail({
        to: email,
        subject: T("Încercare de înregistrare cu adresa ta", "Someone tried to sign up with your address"),
        text: T(
          `Cineva a încercat să creeze un cont nou cu această adresă. Ai deja cont: intră la ${SITE_URL}/cont/autentificare sau resetează parola la ${SITE_URL}/cont/parola-uitata.`,
          `Someone tried to create a new account with this address. You already have one: log in at ${SITE_URL}/cont/autentificare or reset your password at ${SITE_URL}/cont/parola-uitata.`,
        ),
      });
      return { ok: L("Ți-am trimis un e-mail. Deschide linkul din el ca să continui.", "We have sent you an e-mail. Open the link in it to continue.") };
    }
    return { error: L("Există deja un cont cu acest e-mail. Intră în cont sau resetează parola.", "An account with this e-mail already exists. Log in or reset your password.") };
  }
  const [phoneUsed] = await sql`select 1 from users where phone = ${phone.replace(/^\+40/, "0")} and status = 'active'`;
  if (phoneUsed) return { error: L("Numărul de telefon e folosit deja de alt cont.", "This phone number is already used by another account.") };

  const hash = await bcrypt.hash(password, 12);
  const [u] = await sql<{ id: string; role: string }[]>`
    insert into users (email, password_hash, full_name, phone, role, locale)
    values (${email}, ${hash}, ${fullName}, ${phone.replace(/^\+40/, "0")}, ${roleForNewAccount(email, role)}, ${locale})
    returning id, role`;
  await audit(u.id, "cont.creat", u.id, { role: u.role });
  await sendEmailConfirmation(u.id, email, fullName, locale);
  await startSession(u.id);
  // Revenire la pagina de unde a venit (ex. linkul de preluare a unui anunț pregătit de echipă); adminii trec întâi prin 2FA.
  const back = u.role === "admin" ? "/cont/2fa" : safePath(data.get("next"), u.role === "buyer" ? "/anunturi" : "/proprietar");
  redirect(back);
}

const homeFor = (role: string) => (role === "buyer" ? "/anunturi" : role === "admin" ? "/admin" : "/proprietar");

export async function login(_: FormState, data: FormData): Promise<FormState> {
  const L = await getL();
  const email = String(data.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const password = String(data.get("password") ?? "").slice(0, 200);
  const ip = await clientIp();
  // PV-08: 5 încercări greșite pe cont și 20 pe IP la 15 minute.
  if (await limited("login", [{ key: `email:${email}`, limit: 5 }, { key: `ip:${ip}`, limit: 20 }])) return { error: tooManyMsg(L) };

  const [u] = await sql<{ id: string; passwordHash: string; role: string; status: string; totpEnabled: boolean }[]>`
    select id, password_hash, role, status, totp_enabled_at is not null as totp_enabled from users where email = ${email}`;
  const ok = u ? await bcrypt.compare(password, u.passwordHash) : await bcrypt.compare(password, "$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali");
  if (!u || !ok) {
    await hit("login", [`email:${email}`, `ip:${ip}`]);
    if (u) await audit(u.id, "autentificare.esuata", u.id, { ip });
    return { error: L("E-mail sau parolă greșită.", "Wrong e-mail or password.") };
  }
  if (u.status === "closed")
    return { error: L("Contul a fost închis la cererea ta. Dacă te-ai răzgândit, scrie-ne din pagina Contact în 14 zile.", "This account was closed at your request. If you changed your mind, write to us via the Contact page within 14 days.") };
  if (u.status !== "active") return { error: L("Contul este suspendat. Ne poți contesta decizia din pagina Contact.", "This account is suspended. You can appeal via the Contact page.") };
  await clearHits("login", `email:${email}`);

  const next = safePath(data.get("next"), homeFor(u.role));
  if (u.totpEnabled) {
    const session = await getSession();
    session.pending2fa = { userId: u.id, next, at: Date.now() };
    delete session.userId;
    await session.save();
    redirect("/cont/2fa/cod");
  }
  await startSession(u.id);
  if (u.role === "admin") await audit(u.id, "admin.autentificare", u.id, { ip });
  redirect(next);
}

/** Pasul al doilea pentru conturile cu 2FA: codul din aplicație sau un cod de rezervă. */
export async function verifySecondFactor(_: FormState, data: FormData): Promise<FormState> {
  const L = await getL();
  const session = await getSession();
  const p = session.pending2fa;
  if (!p || Date.now() - p.at > 10 * 60 * 1000) redirect("/cont/autentificare");
  if (await limited("2fa", [{ key: `user:${p.userId}`, limit: 6 }])) return { error: tooManyMsg(L) };
  const code = String(data.get("code") ?? "").trim();
  const [u] = await sql<{ totpSecret: string | null; totpRecovery: string[] }[]>`select totp_secret, totp_recovery from users where id = ${p.userId}`;
  let ok = Boolean(u?.totpSecret && verifyTotp(u.totpSecret, code));
  if (!ok && u && /^[a-z0-9]{4}-?[a-z0-9]{4}$/i.test(code)) {
    const h = hashToken(code.replace("-", "").toLowerCase());
    if (u.totpRecovery.includes(h)) {
      await sql`update users set totp_recovery = array_remove(totp_recovery, ${h}) where id = ${p.userId}`;
      await audit(p.userId, "2fa.cod_rezerva_folosit", p.userId);
      ok = true;
    }
  }
  if (!ok) {
    await hit("2fa", [`user:${p.userId}`]);
    return { error: L("Cod greșit. Folosește codul curent din aplicația de autentificare.", "Wrong code. Use the current code from your authenticator app.") };
  }
  await clearHits("2fa", `user:${p.userId}`);
  await startSession(p.userId);
  await audit(p.userId, "admin.autentificare", p.userId, { ip: await clientIp(), doi_factori: true });
  redirect(p.next);
}

/** Activează 2FA după ce utilizatorul a scanat codul QR și a introdus un cod valid. */
export async function enableTwoFactor(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser();
  const L = await getL();
  const secret = String(data.get("secret") ?? "");
  const code = String(data.get("code") ?? "");
  if (!/^[A-Z2-7]{32}$/.test(secret) || !verifyTotp(secret, code))
    return { error: L("Codul nu se potrivește. Verifică ora telefonului și încearcă din nou.", "The code does not match. Check your phone's time and try again.") };
  const recovery = Array.from({ length: 8 }, () => randomBytes(5).toString("hex").slice(0, 8));
  await sql`update users set totp_secret = ${secret}, totp_enabled_at = now(), totp_recovery = ${recovery.map((c) => hashToken(c))}
            where id = ${user.id}`;
  await audit(user.id, "2fa.activat", user.id);
  return {
    ok: L(
      `2FA e activ. Păstrează codurile de rezervă (fiecare merge o singură dată): ${recovery.map((c) => `${c.slice(0, 4)}-${c.slice(4)}`).join("  ")}`,
      `2FA is on. Keep these backup codes (each works once): ${recovery.map((c) => `${c.slice(0, 4)}-${c.slice(4)}`).join("  ")}`,
    ),
  };
}

export async function logout() {
  const session = await getSession();
  session.destroy();
  redirect("/");
}

/** Ieșire de pe toate dispozitivele (PV-07). */
export async function logoutEverywhere() {
  const user = await getCurrentUser();
  if (user) {
    await revokeSessions(user.id);
    await audit(user.id, "sesiuni.revocate", user.id);
  }
  const session = await getSession();
  session.destroy();
  redirect("/cont/autentificare");
}

/** Retrimite linkul de confirmare a e-mailului. */
export async function resendEmailConfirmation(): Promise<FormState> {
  const user = await requireUser();
  const L = await getL();
  if (user.emailVerified) return { ok: L("Adresa e deja confirmată.", "Your address is already confirmed.") };
  if (!emailConfigured()) return { error: L("Trimiterea e-mailurilor nu e încă activă pe site.", "Sending e-mails is not active on the site yet.") };
  if (await limited("email-confirm", [{ key: `user:${user.id}`, limit: 3 }], 60)) return { error: tooManyMsg(L) };
  await hit("email-confirm", [`user:${user.id}`]);
  const [u] = await sql<{ locale: Locale }[]>`select locale from users where id = ${user.id}`;
  await sendEmailConfirmation(user.id, user.email, user.fullName, u.locale);
  return { ok: L("Ți-am trimis un link nou. Verifică și folderul Spam.", "We have sent you a new link. Check your spam folder too.") };
}
