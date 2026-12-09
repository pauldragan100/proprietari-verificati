import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { sql } from "./db";
import { getSession } from "./session";

export type Role = "owner" | "buyer" | "admin";
export type User = { id: string; email: string; fullName: string; role: Role; status: string };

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
  const [u] = await sql<User[]>`
    select id, email, full_name, role, status from users where id = ${session.userId}`;
  if (!u || u.status !== "active") return null;
  return u;
});

export async function requireUser(roles?: Role[]): Promise<User> {
  const u = await getCurrentUser();
  if (!u) redirect("/cont/autentificare");
  if (roles && !roles.includes(u.role)) redirect("/");
  return u;
}

export async function audit(actorId: string | null, action: string, target?: string, meta?: object) {
  await sql`insert into audit_log (actor_id, action, target, meta)
            values (${actorId}, ${action}, ${target ?? null}, ${meta ? sql.json(meta as never) : null})`;
}
