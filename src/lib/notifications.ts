import "server-only";
import { sql } from "./db";
import { sendEmail } from "./email";
import type { Locale } from "./i18n";

export const SITE_URL = process.env.SITE_URL ?? "https://proprietari-verificati.onrender.com";

type Text = { title: string; body: string };
export type Notice = { kind: string; ro: Text; en: Text; link?: string; email?: boolean };

/**
 * Notificare în aplicație (clopoțelul din meniu) + e-mail în limba destinatarului, dacă e configurat Resend.
 * Fără RESEND_API_KEY notificarea rămâne doar în aplicație.
 */
export async function notify(userId: string, n: Notice): Promise<void> {
  const [u] = await sql<{ email: string; locale: Locale; status: string }[]>`select email, locale, status from users where id = ${userId}`;
  if (!u || u.status !== "active") return;
  const [row] = await sql<{ id: string }[]>`
    insert into notifications (user_id, kind, title_ro, title_en, body_ro, body_en, link)
    values (${userId}, ${n.kind}, ${n.ro.title}, ${n.en.title}, ${n.ro.body}, ${n.en.body}, ${n.link ?? null})
    returning id`;
  if (n.email === false) return;
  const t = n[u.locale];
  const status = await sendEmail({
    to: u.email,
    subject: t.title,
    text: [t.body, "", n.link ? `${SITE_URL}${n.link}` : SITE_URL].join("\n"),
  });
  await sql`update notifications set email_status = ${status} where id = ${row.id}`;
}

export type NotificationRow = {
  id: string;
  kind: string;
  titleRo: string;
  titleEn: string;
  bodyRo: string;
  bodyEn: string;
  link: string | null;
  readAt: Date | null;
  createdAt: Date;
};

export async function listNotifications(userId: string, limit = 50): Promise<NotificationRow[]> {
  return sql<NotificationRow[]>`
    select id, kind, title_ro, title_en, body_ro, body_en, link, read_at, created_at
    from notifications where user_id = ${userId} order by created_at desc limit ${limit}`;
}

export async function unreadNotifications(userId: string): Promise<number> {
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from notifications where user_id = ${userId} and read_at is null`;
  return n;
}
