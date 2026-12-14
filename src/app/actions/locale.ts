"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isLocale, LOCALE_COOKIE } from "@/lib/i18n";

/** Schimbă limba site-ului și rămâne pe aceeași pagină. */
export async function setLocale(data: FormData) {
  const lang = data.get("lang");
  const back = String(data.get("back") ?? "/");
  if (isLocale(lang)) {
    (await cookies()).set(LOCALE_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    const user = await getCurrentUser();
    if (user) await sql`update users set locale = ${lang} where id = ${user.id}`;
  }
  redirect(back.startsWith("/") && !back.startsWith("//") ? back : "/");
}
