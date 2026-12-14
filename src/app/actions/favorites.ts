"use server";

import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

/** Adaugă sau scoate un anunț de la favorite. Fără cont, cere autentificarea. */
export async function toggleFavorite(listingId: string): Promise<{ fav?: boolean; login?: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { login: true };
  if (!/^[0-9a-f-]{36}$/.test(listingId)) return {};
  const removed = await sql`delete from favorites where user_id = ${user.id} and listing_id = ${listingId} returning 1`;
  if (removed.length) {
    revalidatePath("/favorite");
    return { fav: false };
  }
  const [l] = await sql`select 1 from listings where id = ${listingId} and status = 'published'`;
  if (!l) return {};
  await sql`insert into favorites (user_id, listing_id) values (${user.id}, ${listingId}) on conflict do nothing`;
  revalidatePath("/favorite");
  return { fav: true };
}
