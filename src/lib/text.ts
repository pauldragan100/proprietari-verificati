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

/**
 * Elimină formulările negate („fără comision”, „nu sunt agenție”, „nu colaborez cu agenții”), care sunt
 * exact ce scrie un proprietar onest (PV-25).
 */
export function withoutNegations(text: string): string {
  return text.replace(
    /\b(f[aă]r[aă]|nu\s+(sunt|suntem|e|este|lucrez\s+cu|lucr[aă]m\s+cu|colaborez\s+cu|colabor[aă]m\s+cu|accept|accept[aă]m|doresc|vreau|v[aă]\s+rog)|zero|0\s*%?)\s+((de|cu|o|un|prin|la)\s+)?(\p{L}+\s+)?(comision(ul|ului)?|agen[tț]i[ei]?|agen[tț]ii(le)?|agen[tț]i|intermediari|intermediere|exclusivitate|colaborare)/giu,
    " ",
  );
}

/** Întoarce semnalele de „limbaj de agenție” găsite într-un text. */
export function agencySignals(text: string): string[] {
  const t = withoutNegations(text);
  const found = new Set<string>();
  for (const { re, label } of AGENCY_PATTERNS) if (re.test(t)) found.add(label);
  return [...found];
}

const PAYMENT_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /\bavans|\barvun|plat[aă] (în|in) avans|garan[tț]ie (în|in) avans/i, label: "avans" },
  { re: /revolut|western\s*union|moneygram|paysafe|crypto|bitcoin|usdt|paypal/i, label: "plată la distanță" },
  { re: /\biban\b|\bRO\d{2}[A-Z]{4}[A-Z0-9]{16}\b|cont(ul)? bancar/i, label: "cont bancar" },
  { re: /(trimite|trimit|vira[tț]i|transfera[tț]i|depune[tț]i).{0,40}(bani|suma|euro|lei|€)/i, label: "transfer de bani" },
  { re: /(sunt|m[aă] aflu|lucrez) (în|in) (str[aă]in[aă]tate|anglia|italia|germania|spania|uk)/i, label: "proprietar plecat" },
  { re: /rezerv(area|a[tț]i|[aă]m).{0,30}(plat|bani|suma|euro)/i, label: "plată pentru rezervare" },
];

const CONTACT_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /(\+?40|0)[\s.-]?7(\s*[\s.-]?\d){8}/, label: "telefon" },
  { re: /[\w.+-]+@[\w-]+\.[\w.]+/, label: "e-mail" },
  { re: /https?:\/\/|www\.|\b[\w-]+\.(ro|com|net|org|eu|io|me|ly)\b\/?/i, label: "link" },
  { re: /whats\s*app|telegram|signal|viber/i, label: "aplicație de mesaje" },
];

/** Semnale de fraudă cu avansuri (PV-11): cereri de plată, transferuri, conturi bancare. */
export function paymentSignals(text: string): string[] {
  return PAYMENT_PATTERNS.filter(({ re }) => re.test(text)).map(({ label }) => label);
}

/** Date de contact scoase în afara platformei: telefon, e-mail, linkuri, aplicații. */
export function contactSignals(text: string): string[] {
  return CONTACT_PATTERNS.filter(({ re }) => re.test(text)).map(({ label }) => label);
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
  const t = withoutNegations(text);
  const found = new Set<string>();
  for (const { re, label } of MESSAGE_PATTERNS) if (re.test(t)) found.add(label);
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

// Domenii de e-mail temporar folosite des pentru conturi de unică folosință (PV-18).
const DISPOSABLE = new Set([
  "mailinator.com", "guerrillamail.com", "guerrillamail.info", "sharklasers.com", "10minutemail.com", "temp-mail.org",
  "tempmail.com", "tempmail.net", "yopmail.com", "yopmail.fr", "trashmail.com", "getnada.com", "dispostable.com",
  "maildrop.cc", "throwawaymail.com", "fakeinbox.com", "mintemail.com", "mohmal.com", "emailondeck.com", "tempr.email",
  "discard.email", "spamgourmet.com", "mailnesia.com", "moakt.com", "tmpmail.org", "burnermail.io", "inboxkitten.com",
]);
export function isDisposableEmail(email: string): boolean {
  const d = email.split("@")[1]?.toLowerCase() ?? "";
  return DISPOSABLE.has(d) || [...DISPOSABLE].some((x) => d.endsWith("." + x));
}
