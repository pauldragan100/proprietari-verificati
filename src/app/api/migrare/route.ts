import { timingSafeEqual } from "node:crypto";
import postgres from "postgres";

/**
 * Mutarea pe serverul nou (Oracle Cloud). Închis dacă variabila MIGRATION_TOKEN (minim 32 de caractere)
 * nu e setată; după mutare variabila se golește și ruta poate fi ștearsă.
 *
 *  GET /api/migrare?ce=env  → variabilele de mediu de care are nevoie serverul nou (JSON)
 *  GET /api/migrare         → toate datele, ca script SQL pentru psql (COPY ... FROM stdin), dintr-o
 *                             singură fotografie consistentă a bazei (repeatable read, doar citire)
 *
 * Baza Render gratuită nu acceptă conexiuni din afară, de aceea datele trec prin aplicație.
 */

export const dynamic = "force-dynamic";

const ENV_KEYS = [
  "SESSION_PASSWORD",
  "CRON_SECRET",
  "ADMIN_EMAILS",
  "ANTHROPIC_API_KEY",
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "CONTACT_EMAIL",
  "OPERATOR_NAME",
  "OPERATOR_ID",
  "OPERATOR_ADDRESS",
  "STAGED_EXPIRE_DAYS",
  "AI_AUTO_APPROVE",
  "AI_DAILY_BUDGET_USD",
  "HIBP_CHECK",
  "GEOCODER_URL",
  "OSRM_URL",
];

function authorized(req: Request): boolean {
  const token = process.env.MIGRATION_TOKEN;
  if (!token || token.length < 32) return false;
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

const ident = (s: string) => `"${s.replace(/"/g, '""')}"`;
const literal = (s: string) => `'${s.replace(/'/g, "''")}'`;

export async function GET(req: Request) {
  if (!authorized(req)) return new Response("Not found", { status: 404 });

  if (new URL(req.url).searchParams.get("ce") === "env") {
    const env: Record<string, string> = {};
    for (const k of ENV_KEYS) {
      const v = process.env[k];
      if (v) env[k] = v;
    }
    return Response.json(env, { headers: { "cache-control": "no-store" } });
  }

  const url = process.env.DATABASE_URL;
  if (!url) return new Response("DATABASE_URL lipsește", { status: 500 });
  const db = postgres(url, { max: 1, ssl: url.includes("render.com") ? "require" : undefined, onnotice: () => {} });
  const enc = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>(
    {
      async start(controller) {
        const write = (s: string) => controller.enqueue(enc.encode(s));
        try {
          await db.begin("isolation level repeatable read read only", async (tx) => {
            const tables = await tx<{ name: string }[]>`
              select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relkind in ('r', 'p') order by c.relname`;
            write("-- Date exportate din Render pentru serverul nou. Se încarcă cu: psql --single-transaction -v ON_ERROR_STOP=1 -f\n");
            write("SET client_encoding = 'UTF8';\nSET session_replication_role = replica;\n");
            if (tables.length) write(`TRUNCATE ${tables.map((t) => `public.${ident(t.name)}`).join(", ")} CASCADE;\n`);
            for (const { name } of tables) {
              const cols = await tx<{ col: string }[]>`
                select a.attname as col from pg_attribute a
                where a.attrelid = ${`public.${ident(name)}`}::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
                order by a.attnum`;
              const colList = cols.map((c) => ident(c.col)).join(", ");
              write(`COPY public.${ident(name)} (${colList}) FROM stdin;\n`);
              const readable = await tx.unsafe(`COPY public.${ident(name)} (${colList}) TO STDOUT`).readable();
              for await (const chunk of readable) {
                controller.enqueue(chunk as Uint8Array);
                // Pozele sunt în baza de date: nu ținem tot exportul în memorie (Render gratuit are 512 MB).
                while ((controller.desiredSize ?? 1) <= 0) await new Promise((r) => setTimeout(r, 5));
              }
              write("\\.\n");
            }
            const seqs = await tx<{ name: string; last: string | null }[]>`
              select s.sequencename as name, s.last_value::text as last
              from pg_sequences s where s.schemaname = 'public'`;
            for (const s of seqs) {
              if (s.last) write(`SELECT setval(${literal(`public.${ident(s.name)}`)}, ${s.last}, true);\n`);
            }
            write("SET session_replication_role = origin;\n-- gata\n");
          });
          controller.close();
        } catch (e) {
          console.error("export migrare eșuat", e);
          controller.error(e);
        } finally {
          await db.end();
        }
      },
    },
    new ByteLengthQueuingStrategy({ highWaterMark: 4 * 1024 * 1024 }),
  );

  return new Response(stream, {
    headers: { "content-type": "application/sql; charset=utf-8", "cache-control": "no-store" },
  });
}

/**
 * POST /api/migrare?ce=jurnal: serverul nou trimite aici jurnalul instalării, ca să apară în jurnalele Render
 * (de acolo îl putem citi fără acces SSH). Doar text, maxim 64 KB.
 */
export async function POST(req: Request) {
  if (!authorized(req)) return new Response("Not found", { status: 404 });
  const text = (await req.text()).slice(-64 * 1024);
  for (const line of text.split("\n")) if (line.trim()) console.log(`[oracle] ${line}`);
  return new Response("ok");
}
