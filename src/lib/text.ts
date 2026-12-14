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

export function formatEur(n: number): string {
  return new Intl.NumberFormat("ro-RO", { style: "currency", currency: "EUR", currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 }).format(n);
}

export const SECTORS = ["Sector 1", "Sector 2", "Sector 3", "Sector 4", "Sector 5", "Sector 6", "Ilfov"] as const;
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

/** Variantele de buget din căutare (preț maxim în euro). */
export const BUDGETS = [
  { v: "", t: "Orice buget" },
  { v: "80000", t: "Până la 80.000 €" },
  { v: "120000", t: "Până la 120.000 €" },
  { v: "160000", t: "Până la 160.000 €" },
  { v: "220000", t: "Până la 220.000 €" },
  { v: "350000", t: "Până la 350.000 €" },
];

export type ListingMode = "vanzare" | "inchiriere";
export const isMode = (v: unknown): v is ListingMode => v === "vanzare" || v === "inchiriere";

/** Bugete pentru chirie (euro pe lună). */
export const RENT_BUDGETS = [
  { v: "", t: "Orice chirie" },
  { v: "350", t: "Până la 350 €/lună" },
  { v: "500", t: "Până la 500 €/lună" },
  { v: "700", t: "Până la 700 €/lună" },
  { v: "1000", t: "Până la 1.000 €/lună" },
  { v: "1500", t: "Până la 1.500 €/lună" },
];

/** Preț afișat: „118.000 €” la vânzare, „650 €/lună” la închiriere. */
export function formatPrice(n: number, mode: ListingMode): string {
  return mode === "inchiriere" ? `${formatEur(n)}/lună` : formatEur(n);
}

/** Limitele de preț acceptate la publicare. */
export const PRICE_LIMITS: Record<ListingMode, { min: number; max: number }> = {
  vanzare: { min: 5000, max: 10_000_000 },
  inchiriere: { min: 50, max: 20_000 },
};
