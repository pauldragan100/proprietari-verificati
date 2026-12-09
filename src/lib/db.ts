import "server-only";
import postgres from "postgres";

declare global {
  var __sql: ReturnType<typeof postgres> | undefined;
}

function create() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL lipsește");
  return postgres(url, {
    max: 10,
    idle_timeout: 30,
    // Render Postgres cere SSL pe conexiunea externă; cea internă merge fără.
    ssl: url.includes("render.com") ? "require" : undefined,
    transform: postgres.camel,
  });
}

// O singură conexiune refolosită între reîncărcările din dezvoltare.
export const sql = globalThis.__sql ?? create();
if (process.env.NODE_ENV !== "production") globalThis.__sql = sql;
