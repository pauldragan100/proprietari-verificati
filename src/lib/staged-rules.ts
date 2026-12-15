// Regulile pentru anunțurile pregătite de echipă (fără server, ușor de testat).
import { BUCURESTI, isCounty, isSector } from "./ro-geo";
import { PRICE_LIMITS, type ListingMode } from "./text";

export const CONSENT_METHODS = {
  telefon: "la telefon",
  in_persoana: "în persoană",
  email: "pe e-mail",
  mesaj: "prin mesaj (SMS, WhatsApp)",
} as const;
export type ConsentMethod = keyof typeof CONSENT_METHODS;
export const isConsentMethod = (v: unknown): v is ConsentMethod => typeof v === "string" && v in CONSENT_METHODS;

/**
 * După câte zile un anunț pregătit și neconfirmat de proprietar se închide (link oprit, poze și extras șterse).
 * Decizia lui Seal (15 dec 2026): în primele 6 luni nu se șterge nimic (variabila STAGED_EXPIRE_DAYS nesetată sau 0);
 * mai târziu se pune STAGED_EXPIRE_DAYS=30 în Render.
 */
export function stagedExpireDays(env: string | undefined = process.env.STAGED_EXPIRE_DAYS): number | null {
  const n = Number(env);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
}
/** Acordul dat acum mai mult de atât trebuie reconfirmat cu proprietarul. */
export const CONSENT_MAX_AGE_DAYS = 60;

export type StagedDraft = {
  ownerName: string | null;
  ownerPhone: string | null;
  ownerEmail: string | null;
  consentOn: Date | string | null;
  consentMethod: string | null;
  county: string | null;
  locality: string | null;
  sector: string | null;
  address: string | null;
  cfNumber: string | null;
  mode: ListingMode;
  title: string | null;
  description: string | null;
  priceEur: number | null;
  rooms: number | null;
  areaM2: number | string | null;
};

export const CF_RE = /^\d{3,9}(-C\d+(-U\d+)?)?$/i;
export const PHONE_RE = /^(\+40|0)7\d{8}$/;

/** Ce mai lipsește ca linkul să poată fi trimis proprietarului (listă goală = gata). */
export function stagedProblems(s: StagedDraft, photoCount: number, now = new Date()): string[] {
  const p: string[] = [];
  if (!s.ownerName || s.ownerName.trim().length < 3) p.push("numele proprietarului");
  if (!s.ownerPhone && !s.ownerEmail) p.push("telefonul sau e-mailul proprietarului");
  if (s.ownerPhone && !PHONE_RE.test(s.ownerPhone.replace(/\s/g, ""))) p.push("telefonul proprietarului (07xxxxxxxx)");
  if (s.ownerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.ownerEmail)) p.push("e-mailul proprietarului");
  if (!isConsentMethod(s.consentMethod)) p.push("cum și-a dat acordul proprietarul");
  if (!s.consentOn) p.push("data acordului");
  else {
    const d = new Date(s.consentOn);
    const ageDays = (now.getTime() - d.getTime()) / 86_400_000;
    if (ageDays < -1) p.push("data acordului e în viitor");
    else if (ageDays > CONSENT_MAX_AGE_DAYS) p.push(`acordul e mai vechi de ${CONSENT_MAX_AGE_DAYS} de zile: sună din nou proprietarul`);
  }
  if (!isCounty(s.county)) p.push("județul");
  else if (s.county === BUCURESTI ? !isSector(s.sector) : !s.locality || s.locality.trim().length < 2) p.push(s.county === BUCURESTI ? "sectorul" : "localitatea");
  if (!s.address || s.address.trim().length < 8) p.push("adresa completă (nu apare în anunț)");
  if (s.cfNumber && !CF_RE.test(s.cfNumber.trim())) p.push("numărul cărții funciare (forma 123456 sau 123456-C1-U5)");
  const t = s.title?.trim() ?? "";
  if (t.length < 10 || t.length > 100) p.push("titlul (10–100 de caractere)");
  if ((s.description?.trim().length ?? 0) < 80) p.push("descrierea (minim 80 de caractere)");
  const lim = PRICE_LIMITS[s.mode];
  if (!s.priceEur || s.priceEur < lim.min || s.priceEur > lim.max) p.push(s.mode === "inchiriere" ? "chiria lunară în euro" : "prețul în euro");
  if (!s.rooms || s.rooms < 1 || s.rooms > 10) p.push("numărul de camere");
  const a = Number(s.areaM2);
  if (!a || a < 10 || a > 2000) p.push("suprafața utilă");
  if (photoCount < 3) p.push("cel puțin 3 fotografii");
  return p;
}

/** Textul de trimis proprietarului prin SMS sau WhatsApp, împreună cu linkul. */
export function inviteMessage(ownerName: string | null, link: string, published = false): string {
  const first = ownerName?.trim().split(/\s+/)[0];
  return `Bună${first ? `, ${first}` : ""}! ` +
    (published
      ? "Am publicat anunțul locuinței dumneavoastră pe Proprietari Verificați, cum am vorbit, cu mențiunea „în curs de verificare”. "
      : "Am pregătit anunțul locuinței dumneavoastră pe Proprietari Verificați, cum am vorbit. ") +
    `Îl preluați în contul dumneavoastră aici: ${link} . Durează câteva minute: vă faceți cont, încărcați extrasul de carte funciară ` +
    `(gratuit din MyEterra) și vă sunăm scurt pentru confirmarea identității.` +
    (published
      ? " După aceea anunțul primește insigna „Proprietar verificat”, iar mesajele cumpărătorilor vin direct la dumneavoastră."
      : " Anunțul apare pe site doar după confirmarea dumneavoastră.");
}

/** Statusul extragerii, pentru istoric și pagina anunțului. */
export const EXTRACT_STATUS: Record<string, { t: string; tone: "green" | "amber" | "red" | "stone" }> = {
  ok: { t: "extras complet", tone: "green" },
  partial: { t: "extras parțial", tone: "amber" },
  blocked: { t: "site-ul blochează citirea", tone: "red" },
  error: { t: "eroare la citire", tone: "red" },
  text: { t: "din text lipit", tone: "stone" },
  manual: { t: "introdus manual", tone: "stone" },
};
