import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "./db";
import { getSession } from "./session";
import { emailConfigured } from "./email";
import { safePath } from "./safe-path";

export type Role = "owner" | "buyer" | "admin";
export type User = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  status: string;
  totpEnabled: boolean;
  emailVerified: boolean;
};

function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

/** Rolul cu care se creează un cont nou: adminii vin din ADMIN_EMAILS. */
export function roleForNewAccount(email: string, wanted: "owner" | "buyer"): Role {
  return adminEmails().has(email.toLowerCase()) ? "admin" : wanted;
}

export const getCurrentUser = cache(async (): Promise<User | null> => {
  const session = await getSession();
  if (!session.userId) return null;
  const [u] = await sql<(User & { sessionVersion: number })[]>`
    select id, email, full_name, role, status, session_version,
           totp_enabled_at is not null as totp_enabled, email_verified_at is not null as email_verified
    from users where id = ${session.userId}`;
  if (!u || u.status !== "active" || (session.v ?? 0) !== u.sessionVersion) return null;
  return { id: u.id, email: u.email, fullName: u.fullName, role: u.role, status: u.status, totpEnabled: u.totpEnabled, emailVerified: u.emailVerified };
});

/** Calea paginii curente (pusă de src/proxy.ts), pentru a reveni aici după autentificare (PV-36). */
export async function currentPath(): Promise<string> {
  return safePath((await headers()).get("x-pv-path"), "/");
}

export async function requireUser(roles?: Role[]): Promise<User> {
  const u = await getCurrentUser();
  if (!u) {
    const here = await currentPath();
    redirect(here === "/" ? "/cont/autentificare" : `/cont/autentificare?next=${encodeURIComponent(here)}`);
  }
  if (roles && !roles.includes(u.role)) redirect("/");
  // Administrarea cere 2FA activ (PV-08).
  if (roles?.includes("admin") && u.role === "admin" && !u.totpEnabled) redirect("/cont/2fa");
  return u;
}

/** Pornește o sesiune nouă pentru cont, legată de versiunea curentă a sesiunilor lui. */
export async function startSession(userId: string) {
  const [{ sessionVersion }] = await sql<{ sessionVersion: number }[]>`select session_version from users where id = ${userId}`;
  const session = await getSession();
  session.userId = userId;
  session.v = sessionVersion;
  delete session.pending2fa;
  await session.save();
}

/** Scoate contul de pe toate dispozitivele (parolă nouă, suspendare, „ieși peste tot”). */
export async function revokeSessions(userId: string) {
  await sql`update users set session_version = session_version + 1 where id = ${userId}`;
}

/** Mesajul de afișat dacă e-mailul trebuie confirmat înainte de acțiune, sau null (PV-18). */
export function emailBlock(u: User, L: (ro: string, en: string) => string): string | null {
  if (u.emailVerified || !emailConfigured()) return null;
  return L(
    "Confirmă mai întâi adresa de e-mail: deschide linkul primit (sau cere altul din pagina Contul meu).",
    "Please confirm your e-mail address first: open the link we sent you (or ask for a new one on the My account page).",
  );
}

export async function audit(actorId: string | null, action: string, target?: string, meta?: object) {
  await sql`insert into audit_log (actor_id, action, target, meta)
            values (${actorId}, ${action}, ${target ?? null}, ${meta ? sql.json(meta as never) : null})`;
}
