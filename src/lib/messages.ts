import "server-only";
import { sql } from "./db";

export type ConversationRow = {
  id: string;
  listingId: string;
  listingTitle: string;
  otherName: string;
  role: "buyer" | "owner";
  lastMessageAt: Date;
  unread: boolean;
};

export async function listConversations(userId: string): Promise<ConversationRow[]> {
  return sql<ConversationRow[]>`
    select c.id, c.listing_id, l.title as listing_title, c.last_message_at,
           case when c.buyer_id = ${userId} then 'buyer' else 'owner' end as role,
           split_part(case when c.buyer_id = ${userId} then o.full_name else b.full_name end, ' ', 1) as other_name,
           exists(
             select 1 from messages m where m.conversation_id = c.id and m.status = 'visible' and m.sender_id <> ${userId}
               and m.created_at > coalesce(case when c.buyer_id = ${userId} then c.buyer_read_at else c.owner_read_at end, 'epoch')
           ) as unread
    from conversations c
    join listings l on l.id = c.listing_id
    join users b on b.id = c.buyer_id
    join users o on o.id = c.owner_id
    where c.buyer_id = ${userId} or c.owner_id = ${userId}
    order by c.last_message_at desc`;
}

export async function unreadCount(userId: string): Promise<number> {
  const [{ n }] = await sql<{ n: number }[]>`
    select count(distinct c.id)::int as n from conversations c
    join messages m on m.conversation_id = c.id
    where (c.buyer_id = ${userId} or c.owner_id = ${userId})
      and m.status = 'visible' and m.sender_id <> ${userId}
      and m.created_at > coalesce(case when c.buyer_id = ${userId} then c.buyer_read_at else c.owner_read_at end, 'epoch')`;
  return n;
}
