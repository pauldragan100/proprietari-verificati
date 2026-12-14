// Două limbi: română (implicită) și engleză. Textele stau direct în cod, câte o pereche:
//   L("Caută", "Search")
// ca fiecare frază să rămână lângă locul unde apare.

export type Locale = "ro" | "en";
export const LOCALES: Locale[] = ["ro", "en"];
export const DEFAULT_LOCALE: Locale = "ro";
export const LOCALE_COOKIE = "lang";

export type Translate = (ro: string, en: string) => string;

export const isLocale = (v: unknown): v is Locale => v === "ro" || v === "en";

export function makeL(locale: Locale): Translate {
  return locale === "en" ? (_ro, en) => en : (ro) => ro;
}

/** Formatul numerelor și datelor pentru fiecare limbă. */
export const INTL_LOCALE: Record<Locale, string> = { ro: "ro-RO", en: "en-GB" };
