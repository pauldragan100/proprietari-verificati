// Rulează migrațiile SQL din db/migrations, în ordine, o singură dată fiecare.
import postgres from "postgres";
import bcrypt from "bcryptjs";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL lipsește");
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
    const done = new Set((await sql<{ name: string }[]>`select name from schema_migrations`).map((r) => r.name));
    const dir = join(process.cwd(), "db", "migrations");
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      if (done.has(file)) continue;
      const body = readFileSync(join(dir, file), "utf8");
      await sql.begin(async (tx) => {
        await tx.unsafe(body);
        await tx`insert into schema_migrations (name) values (${file})`;
      });
      console.log(`migrat: ${file}`);
    }
    console.log("migrații la zi");
    await resetAdminPassword(sql);
  } finally {
    await sql.end();
  }
}

/**
 * Recuperarea contului de administrator fără e-mail: dacă în Render e setat ADMIN_PASSWORD_RESET
 * (minim 10 caractere), la pornire parola conturilor din ADMIN_EMAILS devine această valoare.
 * După ce intri în cont, șterge variabila din Render.
 */
async function resetAdminPassword(sql: postgres.Sql) {
  const pw = process.env.ADMIN_PASSWORD_RESET;
  if (!pw) return;
  if (pw.length < 10) {
    console.warn("ADMIN_PASSWORD_RESET ignorat: are sub 10 caractere");
    return;
  }
  const emails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!emails.length) return;
  // Aceeași valoare se aplică o singură dată: altfel fiecare repornire ar readuce parola din variabilă.
  const applied = await sql<{ password_hash: string }[]>`select password_hash from admin_password_resets_applied`;
  for (const a of applied) {
    if (await bcrypt.compare(pw, a.password_hash)) {
      console.warn("ADMIN_PASSWORD_RESET a fost deja aplicată; nu o mai aplic. Șterge variabila din Render.");
      return;
    }
  }
  const hash = await bcrypt.hash(pw, 12);
  const rows = await sql`update users set password_hash = ${hash}, status = 'active' where lower(email) = any(${emails}) returning email`;
  await sql`insert into admin_password_resets_applied (password_hash) values (${hash})`;
  console.log(`parola de administrator resetată pentru ${rows.length} cont(uri); șterge ADMIN_PASSWORD_RESET din Render`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
