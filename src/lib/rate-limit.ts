import "server-only";
import { headers } from "next/headers";
import { sql } from "./db";

/** IP-ul clientului, așa cum îl transmite Render (primul din X-Forwarded-For). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim().slice(0, 64);
}

type Rule = { key: string; limit: number };

/**
 * Adevărat dacă oricare cheie (ex. „ip:1.2.3.4”, „email:x@y.ro”) a depășit limita în fereastra dată.
 * Încercările se notează cu hit(); cele vechi se șterg din când în când.
 */
export async function limited(kind: string, rules: Rule[], windowMinutes = 15): Promise<boolean> {
  for (const r of rules) {
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int as n from auth_attempts
      where kind = ${kind} and key = ${r.key} and created_at > now() - make_interval(mins => ${windowMinutes})`;
    if (n >= r.limit) return true;
  }
  return false;
}

export async function hit(kind: string, keys: string[]) {
  for (const key of keys) await sql`insert into auth_attempts (kind, key) values (${kind}, ${key})`;
  if (Math.random() < 0.02) await sql`delete from auth_attempts where created_at < now() - interval '1 day'`;
}

export async function clearHits(kind: string, key: string) {
  await sql`delete from auth_attempts where kind = ${kind} and key = ${key}`;
}
