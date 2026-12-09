"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/db";
import { audit, getCurrentUser, requireUser } from "@/lib/auth";
import { moderateMessage } from "@/lib/ai";
import { MAX_NEW_CONVERSATIONS_PER_DAY, messageSignals } from "@/lib/text";
import type { FormState } from "@/components/form";

const body = z.string().trim().min(2, "Scrie un mesaj.").max(2000, "Mesajul are maxim 2.000 de caractere.");

function blocked(text: string): string | null {
  const s = messageSignals(text);
  return s.length
    ? `Mesajul pare o ofertă de intermediere (${s.join(", ")}). Pe platformă nu se acceptă agenți sau comisioane.`
    : null;
}

/** AI-ul verifică mesajul după trimitere; dacă pare agent sau spam, îl ascunde până la revizuire. */
function moderateLater(messageId: string, text: string) {
  after(async () => {
    const m = await moderateMessage(text);
    if (!m) return;
    const held = m.verdict !== "ok";
    await sql`update messages set moderation = ${sql.json(m as never)},
              status = case when ${held} and status = 'visible' then 'held' else status end
              where id = ${messageId}`;
  });
}

export async function startConversation(_: FormState, data: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Intră în cont ca să-i scrii proprietarului." };
  const listingId = String(data.get("listingId"));
  const parsed = body.safeParse(data.get("body"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const why = blocked(parsed.data);
  if (why) return { error: why };

  const [l] = await sql<{ ownerId: string; status: string }[]>`select owner_id, status from listings where id = ${listingId}`;
  if (!l || l.status !== "published") return { error: "Anunțul nu mai este activ." };
  if (l.ownerId === user.id) return { error: "Acesta e anunțul tău." };

  const [existing] = await sql<{ id: string }[]>`
    select id from conversations where listing_id = ${listingId} and buyer_id = ${user.id}`;
  if (!existing) {
    // Un cumpărător real nu scrie la zeci de proprietari pe zi; un agent care „are un client” da.
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int as n from conversations where buyer_id = ${user.id} and created_at > now() - interval '1 day'`;
    if (n >= MAX_NEW_CONVERSATIONS_PER_DAY)
      return { error: "Ai contactat deja mulți proprietari azi. Poți scrie din nou mâine." };
  }

  const conversationId = existing?.id ?? (await sql<{ id: string }[]>`
      insert into conversations (listing_id, buyer_id, owner_id, buyer_read_at)
      values (${listingId}, ${user.id}, ${l.ownerId}, now()) returning id`)[0].id;
  const [msg] = await sql<{ id: string }[]>`
    insert into messages (conversation_id, sender_id, body) values (${conversationId}, ${user.id}, ${parsed.data}) returning id`;
  await sql`update conversations set last_message_at = now(), buyer_read_at = now() where id = ${conversationId}`;
  await audit(user.id, "conversatie.mesaj", conversationId);
  moderateLater(msg.id, parsed.data);
  redirect(`/mesaje/${conversationId}`);
}

export async function sendMessage(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser();
  const conversationId = String(data.get("conversationId"));
  const parsed = body.safeParse(data.get("body"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const [c] = await sql<{ buyerId: string; ownerId: string }[]>`
    select buyer_id, owner_id from conversations where id = ${conversationId}`;
  if (!c || (c.buyerId !== user.id && c.ownerId !== user.id)) return { error: "Conversația nu există." };
  if (c.buyerId === user.id) {
    const why = blocked(parsed.data);
    if (why) return { error: why };
  }
  const [msg] = await sql<{ id: string }[]>`
    insert into messages (conversation_id, sender_id, body) values (${conversationId}, ${user.id}, ${parsed.data}) returning id`;
  const readCol = c.buyerId === user.id ? sql`buyer_read_at` : sql`owner_read_at`;
  await sql`update conversations set last_message_at = now(), ${readCol} = now() where id = ${conversationId}`;
  if (c.buyerId === user.id) moderateLater(msg.id, parsed.data);
  revalidatePath(`/mesaje/${conversationId}`);
  return { ok: "" };
}

export async function reviewHeldMessage(data: FormData) {
  const admin = await requireUser(["admin"]);
  const id = String(data.get("id"));
  const action = String(data.get("action"));
  if (action === "release") await sql`update messages set status = 'visible' where id = ${id} and status = 'held'`;
  if (action === "remove" || action === "suspend") await sql`update messages set status = 'removed' where id = ${id}`;
  if (action === "suspend") await sql`update users set status = 'suspended' where id = (select sender_id from messages where id = ${id})`;
  await audit(admin.id, `mesaj.${action}`, id);
  revalidatePath("/admin");
}
