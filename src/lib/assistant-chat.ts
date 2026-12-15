import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import type Anthropic from "@anthropic-ai/sdk";
import { sql } from "./db";
import type { ChatItem } from "./agent";

export const VISITOR_COOKIE = "pv_asist";

const hash = (v: string) => createHash("sha256").update(v).digest("hex");

/** Amprenta vizitatorului fără cont (din cookie); cu create=true pune cookie-ul dacă lipsește. */
export async function visitorKey(create = false): Promise<string | null> {
  const jar = await cookies();
  let v = jar.get(VISITOR_COOKIE)?.value;
  if (!v || !/^[0-9a-f-]{36}$/.test(v)) {
    if (!create) return null;
    v = randomUUID();
    jar.set(VISITOR_COOKIE, v, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  return hash(v);
}

export type ChatRow = {
  id: string;
  userId: string | null;
  history: Anthropic.Beta.BetaMessageParam[];
  display: ChatItem[];
  turns: number;
};

/** Conversația, doar dacă aparține celui care o cere (cont sau același browser). */
export async function loadChat(id: string, userId: string | null, vkey: string | null): Promise<ChatRow | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const [c] = await sql<ChatRow[]>`
    select id, user_id, history, display, turns from assistant_chats
    where id = ${id} and updated_at > now() - interval '30 days'
      and ((${userId}::uuid is not null and user_id = ${userId}) or (${vkey}::text is not null and visitor_key = ${vkey}))`;
  return c ?? null;
}

/** Ultima conversație a utilizatorului (sau a browserului), ca să o reia când revine. */
export async function latestChat(userId: string | null): Promise<ChatRow | null> {
  const vkey = await visitorKey(false);
  if (!userId && !vkey) return null;
  const [c] = await sql<ChatRow[]>`
    select id, user_id, history, display, turns from assistant_chats
    where updated_at > now() - interval '30 days'
      and ((${userId}::uuid is not null and user_id = ${userId}) or (${vkey}::text is not null and visitor_key = ${vkey}))
    order by updated_at desc limit 1`;
  return c ?? null;
}
