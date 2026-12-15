"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/db";
import { audit, emailBlock, getCurrentUser, requireUser } from "@/lib/auth";
import { moderateMessage } from "@/lib/ai";
import { autoReplyTo } from "@/lib/auto-reply";
import { contactSignals, MAX_NEW_CONVERSATIONS_PER_DAY, messageSignals, paymentSignals } from "@/lib/text";
import { suspendUser } from "@/lib/moderation";
import type { FormState } from "@/components/form";
import { getL } from "@/lib/locale";
import type { Translate } from "@/lib/i18n";

const bodySchema = (L: Translate) =>
  z.string().trim().min(2, L("Scrie un mesaj.", "Write a message.")).max(2000, L("Mesajul are maxim 2.000 de caractere.", "Messages can have at most 2,000 characters."));

function blocked(text: string, L: Translate): string | null {
  const s = messageSignals(text);
  return s.length
    ? L(
        `Mesajul pare o ofertă de intermediere (${s.join(", ")}). Pe platformă nu se acceptă agenți sau comisioane.`,
        `This message looks like an agency offer (${s.join(", ")}). Agents and commissions are not allowed here.`,
      )
    : null;
}

/**
 * Filtrul care rulează înainte ca mesajul să ajungă la destinatar, în ambele sensuri (PV-11):
 * cererile de bani (avans, Revolut, IBAN) sunt reținute până le vede un om; datele de contact trec,
 * dar conversația afișează un avertisment.
 */
function screen(text: string): { status: "visible" | "held"; moderation: { payment: string[]; contact: string[] } | null } {
  const payment = paymentSignals(text);
  const contact = contactSignals(text);
  if (!payment.length && !contact.length) return { status: "visible", moderation: null };
  return { status: payment.length ? "held" : "visible", moderation: { payment, contact } };
}

const heldNotice = (L: Translate) =>
  L(
    "Mesajul pomenește bani sau plăți, așa că îl verificăm înainte să ajungă la destinatar. Pe platformă nu se plătesc avansuri înainte de notar.",
    "Your message mentions money or payments, so we check it before it reaches the other person. No deposits are paid here before the notary.",
  );

/**
 * AI-ul verifică mesajul după trimitere; dacă pare agent sau spam, îl ascunde până la revizuire.
 * La mesajele cumpărătorilor, abia după moderare răspunde asistentul proprietarului (dacă e pornit).
 */
function moderateLater(messageId: string, text: string, fromBuyer = false) {
  after(async () => {
    const m = await moderateMessage(text);
    if (m) {
      const held = m.verdict !== "ok";
      await sql`update messages set moderation = ${sql.json(m as never)},
                status = case when ${held} and status = 'visible' then 'held' else status end
                where id = ${messageId}`;
    }
    if (fromBuyer) await autoReplyTo(messageId);
  });
}

export async function startConversation(_: FormState, data: FormData): Promise<FormState> {
  const L = await getL();
  const user = await getCurrentUser();
  if (!user) return { error: L("Intră în cont ca să-i scrii proprietarului.", "Log in to message the owner.") };
  const mustConfirm = emailBlock(user, L);
  if (mustConfirm) return { error: mustConfirm };
  const listingId = String(data.get("listingId"));
  const parsed = bodySchema(L).safeParse(data.get("body"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const why = blocked(parsed.data, L);
  if (why) return { error: why };

  const [l] = await sql<{ ownerId: string; status: string; ownerStatus: string }[]>`
    select l.owner_id, l.status, u.status as owner_status from listings l join users u on u.id = l.owner_id where l.id = ${listingId}`;
  if (!l || l.status !== "published" || l.ownerStatus !== "active") return { error: L("Anunțul nu mai este activ.", "This listing is no longer active.") };
  if (l.ownerId === user.id) return { error: L("Acesta e anunțul tău.", "This is your own listing.") };

  const [existing] = await sql<{ id: string }[]>`
    select id from conversations where listing_id = ${listingId} and buyer_id = ${user.id}`;
  if (!existing) {
    // Un cumpărător real nu scrie la zeci de proprietari pe zi; un agent care „are un client” da.
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int as n from conversations where buyer_id = ${user.id} and created_at > now() - interval '1 day'`;
    if (n >= MAX_NEW_CONVERSATIONS_PER_DAY)
      return { error: L("Ai contactat deja mulți proprietari azi. Poți scrie din nou mâine.", "You have already contacted many owners today. You can write again tomorrow.") };
  }

  const conversationId = existing?.id ?? (await sql<{ id: string }[]>`
      insert into conversations (listing_id, buyer_id, owner_id, buyer_read_at)
      values (${listingId}, ${user.id}, ${l.ownerId}, now()) returning id`)[0].id;
  const sc = screen(parsed.data);
  const [msg] = await sql<{ id: string }[]>`
    insert into messages (conversation_id, sender_id, body, status, moderation)
    values (${conversationId}, ${user.id}, ${parsed.data}, ${sc.status}, ${sc.moderation ? sql.json(sc.moderation) : null}) returning id`;
  await sql`update conversations set last_message_at = now(), buyer_read_at = now() where id = ${conversationId}`;
  await audit(user.id, "conversatie.mesaj", conversationId, sc.moderation ?? undefined);
  moderateLater(msg.id, parsed.data, true);
  redirect(`/mesaje/${conversationId}${sc.status === "held" ? "?retinut=1" : ""}`);
}

export async function sendMessage(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser();
  const L = await getL();
  const mustConfirm = emailBlock(user, L);
  if (mustConfirm) return { error: mustConfirm };
  const conversationId = String(data.get("conversationId"));
  const parsed = bodySchema(L).safeParse(data.get("body"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const [c] = await sql<{ buyerId: string; ownerId: string }[]>`
    select buyer_id, owner_id from conversations where id = ${conversationId}`;
  if (!c || (c.buyerId !== user.id && c.ownerId !== user.id)) return { error: L("Conversația nu există.", "This conversation does not exist.") };
  if (c.buyerId === user.id) {
    const why = blocked(parsed.data, L);
    if (why) return { error: why };
  }
  const sc = screen(parsed.data);
  const [msg] = await sql<{ id: string }[]>`
    insert into messages (conversation_id, sender_id, body, status, moderation)
    values (${conversationId}, ${user.id}, ${parsed.data}, ${sc.status}, ${sc.moderation ? sql.json(sc.moderation) : null}) returning id`;
  const readCol = c.buyerId === user.id ? sql`buyer_read_at` : sql`owner_read_at`;
  await sql`update conversations set last_message_at = now(), ${readCol} = now() where id = ${conversationId}`;
  moderateLater(msg.id, parsed.data, c.buyerId === user.id);
  revalidatePath(`/mesaje/${conversationId}`);
  return { ok: sc.status === "held" ? heldNotice(L) : "" };
}

export async function reviewHeldMessage(data: FormData) {
  const admin = await requireUser(["admin"]);
  const id = String(data.get("id"));
  const action = String(data.get("action"));
  if (action === "release") await sql`update messages set status = 'visible' where id = ${id} and status = 'held'`;
  if (action === "remove" || action === "suspend") await sql`update messages set status = 'removed' where id = ${id}`;
  if (action === "suspend") {
    const [m] = await sql<{ senderId: string }[]>`select sender_id from messages where id = ${id}`;
    if (m) await suspendUser(m.senderId, admin.id, "mesaj raportat sau reținut la moderare");
  }
  await audit(admin.id, `mesaj.${action}`, id);
  revalidatePath("/admin");
}

/** Destinatarul raportează un mesaj: îl ascundem până îl vede un administrator (PV-11). */
export async function reportMessage(data: FormData) {
  const user = await requireUser();
  const id = String(data.get("id"));
  if (!/^[0-9a-f-]{36}$/.test(id)) return;
  const [m] = await sql<{ conversationId: string }[]>`
    update messages m set status = 'held',
      moderation = coalesce(m.moderation, '{}'::jsonb) || jsonb_build_object('reported_by', ${user.id}::text)
    from conversations c
    where m.id = ${id} and c.id = m.conversation_id and m.sender_id <> ${user.id}
      and (c.buyer_id = ${user.id} or c.owner_id = ${user.id}) and m.status = 'visible'
    returning m.conversation_id`;
  if (!m) return;
  await audit(user.id, "mesaj.raportat", id);
  revalidatePath(`/mesaje/${m.conversationId}`);
}
