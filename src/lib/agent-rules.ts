// Reguli pure pentru agentul imobiliar virtual (fără server, ușor de testat).
import { z } from "zod";
import { agencySignals, contactSignals, messageSignals, paymentSignals } from "./text";
import { BUCHAREST_SECTORS, COUNTY_NAMES } from "./ro-geo";

/** Cât poate scrie cel care caută într-un mesaj și câte mesaje are o conversație. */
export const CHAT_MAX_CHARS = 1000;
export const CHAT_MAX_TURNS = 30;
/** Câte apeluri de instrumente face agentul pentru un singur mesaj, cel mult. */
export const CHAT_MAX_TOOL_ROUNDS = 6;
/** Limitele de mesaje: vizitator fără cont (pe IP) și cont, pe oră și pe zi. */
export const CHAT_LIMITS = {
  anonPerHour: 20,
  anonPerDay: 60,
  userPerHour: 40,
  userPerDay: 150,
};
/** Răspunsuri automate: câte pe conversație în 24 de ore. */
export const AUTO_REPLY_PER_CONVERSATION_DAY = 4;
/** Dacă proprietarul a scris el însuși de curând, asistentul îl lasă să continue. */
export const AUTO_REPLY_OWNER_QUIET_MIN = 60;
export const FAQ_MAX_CHARS = 3000;

/** Plafonul zilnic de cost AI, în dolari (AI_DAILY_BUDGET_USD; implicit 5). */
export function dailyBudgetUsd(env: string | undefined = process.env.AI_DAILY_BUDGET_USD): number {
  const n = Number(env);
  return Number.isFinite(n) && n > 0 ? n : 5;
}

/** Prețurile pe milion de tokeni (Claude Opus 5.5, dec. 2026). Scrierea în cache costă 1,25× intrarea. */
const PRICES: Record<string, { input: number; output: number; cacheRead: number }> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 },
};
const FALLBACK_PRICE = { input: 5, output: 25, cacheRead: 0.5 };

export type UsageNumbers = { input: number; output: number; cacheRead: number; cacheWrite: number };

export function costUsd(model: string, u: UsageNumbers): number {
  const p = PRICES[model] ?? FALLBACK_PRICE;
  return (u.input * p.input + u.output * p.output + u.cacheRead * p.cacheRead + u.cacheWrite * p.input * 1.25) / 1_000_000;
}

/**
 * Textul scris de alții (titluri, descrieri, mesaje, notițele proprietarului) intră la model doar ca date,
 * între etichete. Scoatem orice încercare de a închide eticheta din interior.
 */
export function asData(tag: string, text: string): string {
  const clean = text.replace(/<\/?\s*date[_a-z]*\s*>/gi, " ").replace(/\u0000/g, "");
  return `<${tag}>\n${clean}\n</${tag}>`;
}

/** Ce nu are voie să apară într-un răspuns al asistentului de căutare: date de contact. */
export function chatReplyProblems(text: string): string[] {
  return contactSignals(text).filter((s) => s !== "link");
}

/** Ce nu are voie să apară într-un răspuns automat trimis în numele proprietarului. */
export function autoReplyProblems(text: string): string[] {
  return [...new Set([...contactSignals(text), ...paymentSignals(text), ...messageSignals(text), ...agencySignals(text)])];
}

/** Notițele proprietarului pentru asistent: fără date de contact, bani sau limbaj de agenție. */
export function faqProblems(text: string): string[] {
  return [...new Set([...contactSignals(text), ...paymentSignals(text), ...agencySignals(text)])];
}

// ——— Intrările instrumentelor (validate aici, nu presupunem că modelul le-a scris corect) ———

const int = (min: number, max: number) => z.number().int().min(min).max(max);

export const SearchInput = z.object({
  tranzactie: z.enum(["vanzare", "inchiriere"]).optional(),
  judet: z.string().max(40).optional(),
  sector: z.string().max(12).optional(),
  camere: int(1, 10).optional(),
  pret_max: int(1, 20_000_000).optional(),
  pret_min: int(1, 20_000_000).optional(),
  tip_locuinta: z.enum(["apartament", "casa"]).optional(),
  suprafata_min: int(1, 5000).optional(),
  cuvinte: z.string().max(80).optional(),
  ordonare: z.enum(["noi", "asc", "desc"]).optional(),
});
export type SearchInput = z.infer<typeof SearchInput>;

const uuid = z.string().regex(/^[0-9a-f-]{36}$/, "id invalid");
export const ListingIdInput = z.object({ anunt_id: uuid });
export const SlotsInput = z.object({ anunt_id: uuid, zi: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() });
export const ProposeInput = z
  .object({ anunt_id: uuid, start: z.number().int().positive().optional(), open_house_id: uuid.optional() })
  .refine((v) => Boolean(v.start) !== Boolean(v.open_house_id), "dă fie start, fie open_house_id");

/** Normalizează județul și sectorul scrise de model („Bucuresti”, „sector 3”, „3”). */
export function normalizePlace(judet?: string, sector?: string): { county?: string; sector?: string; note?: string } {
  const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const out: { county?: string; sector?: string; note?: string } = {};
  if (judet) {
    const f = fold(judet).replace(/^(jud(etul)?\.?|municipiul)\s+/, "");
    const hit = COUNTY_NAMES.find((c) => fold(c) === f) ?? (["bucharest", "bucuresti", "ilfov-bucuresti"].includes(f) ? "București" : undefined);
    if (hit) out.county = hit;
    else out.note = `Județul „${judet}” nu există; am căutat în toată țara.`;
  }
  if (sector) {
    const m = /([1-6])/.exec(sector);
    if (m) {
      out.sector = BUCHAREST_SECTORS[Number(m[1]) - 1];
      out.county ??= "București";
    }
  }
  return out;
}

/** Răspunsul structurat pentru mesajele cumpărătorilor. */
export const AutoReplySchema = z.object({
  decizie: z
    .enum(["raspunde", "transmite_proprietarului"])
    .describe("raspunde = informația cerută apare clar în datele anunțului sau în notițele proprietarului; altfel transmite_proprietarului."),
  raspuns: z.string().describe("Răspunsul pentru cumpărător, în limba lui, 1–4 propoziții. Gol dacă decizia e transmite_proprietarului."),
  subiect: z.string().describe("Despre ce a întrebat cumpărătorul, în 3–8 cuvinte, în română (pentru notificarea proprietarului)."),
});
export type AutoReply = z.infer<typeof AutoReplySchema>;

/**
 * Decizia finală pentru un răspuns automat: chiar dacă modelul a vrut să răspundă,
 * îl trimitem proprietarului dacă textul e gol, prea lung sau atinge ceva interzis.
 */
export function finalAutoReply(r: AutoReply | null): { send: string | null; escalate: boolean; reason: string } {
  if (!r) return { send: null, escalate: true, reason: "fara_raspuns" };
  if (r.decizie !== "raspunde") return { send: null, escalate: true, reason: "modelul_a_transmis" };
  const text = r.raspuns.trim();
  if (text.length < 2 || text.length > 900) return { send: null, escalate: true, reason: "lungime" };
  const bad = autoReplyProblems(text);
  if (bad.length) return { send: null, escalate: true, reason: `filtru: ${bad.join(", ")}` };
  return { send: text, escalate: false, reason: "ok" };
}
