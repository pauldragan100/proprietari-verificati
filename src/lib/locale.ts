import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, makeL, type Locale, type Translate } from "./i18n";

/** Limba aleasă (cookie „lang”), română dacă nu a ales nimic. */
export const getLocale = cache(async (): Promise<Locale> => {
  const v = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(v) ? v : DEFAULT_LOCALE;
});

export async function getL(): Promise<Translate> {
  return makeL(await getLocale());
}

/** Titlul paginii în limba curentă (pentru generateMetadata). */
export async function titleMeta(ro: string, en: string) {
  const L = await getL();
  return { title: L(ro, en) };
}
