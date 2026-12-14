import { INTL_LOCALE, makeL, type Locale } from "./i18n";
// Funcții pure (fără server), ușor de testat.

/** Normalizează un nume: fără diacritice, litere mici, fără cratime/puncte, spații unice. */
export function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[şș]/gi, "s")
    .replace(/[ţț]/gi, "t")
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Numele din buletin apare printre proprietarii din extras?
 * Tolerant la diacritice, ordinea numelor și prenume compuse:
 * toate cuvintele din numele mai scurt trebuie să apară în cel mai lung.
 */
export function namesMatch(idName: string, ownerName: string): boolean {
  const a = normalizeName(idName).split(" ").filter(Boolean);
  const b = normalizeName(ownerName).split(" ").filter(Boolean);
  if (a.length === 0 || b.length === 0) return false;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length < 2) return false;
  const pool = new Set(long);
  return short.every((w) => pool.has(w));
}

const AGENCY_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /comision/i, label: "comision" },
  { re: /exclusivitate|exclusiv prin/i, label: "exclusivitate" },
  { re: /agen[tț]ie|agent imobiliar|consultant imobiliar/i, label: "agenție" },
  { re: /v[aă] a[sș]tept[aă]m la (sediu|birou)/i, label: "birou" },
  { re: /tax[aă] de vizionare/i, label: "taxă de vizionare" },
  { re: /clien[tț]ii no[sș]tri|portofoliul nostru/i, label: "portofoliu" },
  { re: /colaborare cu agen/i, label: "colaborare agenții" },
];

/** Întoarce semnalele de „limbaj de agenție” găsite într-un text. */
export function agencySignals(text: string): string[] {
  const found = new Set<string>();
  for (const { re, label } of AGENCY_PATTERNS) if (re.test(text)) found.add(label);
  return [...found];
}

export function formatEur(n: number, locale: Locale = "ro"): string {
  return new Intl.NumberFormat(INTL_LOCALE[locale], { style: "currency", currency: "EUR", currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 }).format(n);
}

export const MAX_ACTIVE_LISTINGS = 3;
export const EXTRACT_MAX_AGE_DAYS = 30;

const MESSAGE_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /comision/i, label: "comision" },
  { re: /exclusivitate/i, label: "exclusivitate" },
  { re: /am (mai )?(mul[tț]i )?clien[tț]i|clien[tț]ii (mei|no[sș]tri)|pentru un client/i, label: "clienți" },
  { re: /colaborare|colabor[aă]m/i, label: "colaborare" },
  { re: /agen[tț]ie|agent imobiliar|consultant imobiliar/i, label: "agenție" },
  { re: /preiau (eu )?v[aâ]nzarea|v[aă] ajut s[aă] v[aâ]nde[tț]i/i, label: "intermediere" },
];

/** Semnale că un mesaj vine de la un agent, nu de la un cumpărător. */
export function messageSignals(text: string): string[] {
  const found = new Set<string>();
  for (const { re, label } of MESSAGE_PATTERNS) if (re.test(text)) found.add(label);
  return [...found];
}

export const MAX_NEW_CONVERSATIONS_PER_DAY = 10;


export type ListingMode = "vanzare" | "inchiriere";
export const isMode = (v: unknown): v is ListingMode => v === "vanzare" || v === "inchiriere";


/** Preț afișat: „118.000 €” la vânzare, „650 €/lună” la închiriere. */
export function formatPrice(n: number, mode: ListingMode, locale: Locale = "ro"): string {
  return mode === "inchiriere" ? `${formatEur(n, locale)}${locale === "en" ? "/month" : "/lună"}` : formatEur(n, locale);
}

/** Variantele de buget din căutare (preț maxim în euro, la chirie pe lună). */
export function budgetOptions(mode: ListingMode, locale: Locale): { v: string; t: string }[] {
  const L = makeL(locale);
  const values = mode === "inchiriere" ? [350, 500, 700, 1000, 1500] : [80000, 120000, 160000, 220000, 350000];
  return [
    { v: "", t: mode === "inchiriere" ? L("Orice chirie", "Any rent") : L("Orice buget", "Any budget") },
    ...values.map((v) => ({ v: String(v), t: `${L("Până la", "Up to")} ${formatPrice(v, mode, locale)}` })),
  ];
}

/** Limitele de preț acceptate la publicare. */
export const PRICE_LIMITS: Record<ListingMode, { min: number; max: number }> = {
  vanzare: { min: 5000, max: 10_000_000 },
  inchiriere: { min: 50, max: 20_000 },
};
