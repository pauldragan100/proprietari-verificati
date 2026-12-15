// Câmpurile detaliate ale unui anunț (băi, încălzire, stare, dotări, vânzător…), găsite în text după etichetele
// folosite de portalurile românești („Nr. băi: 2”, „Sistem încălzire: centrală proprie”). Fără server, ușor de testat.

export type SellerType = "proprietar" | "agentie" | "dezvoltator";

export type ExtraFields = {
  sellerType?: SellerType | null;
  agencyName?: string | null;
  contactName?: string | null;
  publishedAddress?: string | null;
  neighborhood?: string | null;
  builtAreaM2?: number | null;
  totalFloors?: number | null;
  bathrooms?: number | null;
  heating?: string | null;
  condition?: string | null;
  amenities?: string[];
  features?: string[];
  vatInfo?: string | null;
  commissionInfo?: string | null;
  depositInfo?: string | null;
  areaInfo?: string | null;
  availability?: string | null;
  originalPrice?: string | null;
  photoUrls?: string[];
};

/** Etichetele câmpurilor, așa cum apar pe portaluri (fără diacritice, litere mici). */
export const EXTRA_LABELS: Record<keyof ExtraFields, string> = {
  sellerType: "Tip vânzător",
  agencyName: "Agenție",
  contactName: "Persoană de contact",
  publishedAddress: "Adresa publicată",
  neighborhood: "Cartier / zonă",
  builtAreaM2: "Suprafață construită (m²)",
  totalFloors: "Număr etaje clădire",
  bathrooms: "Număr băi",
  heating: "Încălzire",
  condition: "Stare",
  amenities: "Dotări",
  features: "Caracteristici suplimentare",
  vatInfo: "TVA",
  commissionInfo: "Comision",
  depositInfo: "Garanție",
  areaInfo: "Despre zonă",
  availability: "Disponibilitate",
  originalPrice: "Preț în anunț (altă monedă)",
  photoUrls: "Linkurile pozelor din anunț",
};

const fold = (t: string) =>
  t.toLowerCase().replace(/[ăâ]/g, "a").replace(/î/g, "i").replace(/[șş]/g, "s").replace(/[țţ]/g, "t");

/** Valoarea de după o etichetă: „Eticheta: valoare” sau „Eticheta” pe un rând și valoarea pe următorul. */
function labeled(lines: string[], folded: string[], labels: RegExp): string | null {
  for (let i = 0; i < folded.length; i++) {
    const m = folded[i].match(labels);
    if (!m || m.index !== 0) continue;
    const after = lines[i].slice(m[0].length).replace(/^\s*[:\-–]\s*/, "").trim();
    if (after) return after.slice(0, 120);
    const next = lines[i + 1]?.trim();
    if (next && next.length <= 80) return next;
  }
  return null;
}

const num = (s: string | null) => {
  if (!s) return null;
  const m = s.match(/\d+(?:[.,]\d+)?/);
  return m ? Number(m[0].replace(",", ".")) : null;
};

const AMENITIES: [RegExp, string][] = [
  [/aer condi[tț]ionat|\bac\b|climatizare/i, "aer condiționat"],
  [/centrala? (termic[aă] )?proprie|central[aă] de apartament/i, "centrală proprie"],
  [/parcare|loc de parcare|garaj/i, "parcare"],
  [/lift|ascensor/i, "lift"],
  [/balcon/i, "balcon"],
  [/teras[aă]/i, "terasă"],
  [/mobilat/i, "mobilat"],
  [/utilat|ma[sș]in[aă] de sp[aă]lat|frigider|cuptor/i, "utilat"],
  [/boxa|box[aă]|debara/i, "boxă"],
  [/interfon|videointerfon/i, "interfon"],
  [/pa(z|s)[aă]|recep[tț]ie|securitate 24/i, "pază"],
  [/gr[aă]din[aă]|curte/i, "curte / grădină"],
  [/internet|fibr[aă]/i, "internet"],
  [/pet friendly|animale (de companie )?acceptate/i, "acceptă animale"],
];

/** Câmpurile detaliate găsite în text (gol dacă nu apare nimic). */
export function labeledFacts(text: string): ExtraFields {
  const lines = text.replace(/\r/g, "").split("\n").map((l) => l.trim()).filter(Boolean);
  const folded = lines.map(fold);
  const all = fold(text);
  const out: ExtraFields = {};

  const built = labeled(lines, folded, /suprafata construita|suprafata totala construita/);
  if (built) out.builtAreaM2 = num(built);
  const floors = labeled(lines, folded, /(nr\.?|numar) (de )?etaje( cladire)?|regim (de )?inaltime|etaje cladire/);
  if (floors) out.totalFloors = floors.match(/p\s*\+\s*(\d+)/i) ? Number(floors.match(/p\s*\+\s*(\d+)/i)![1]) : num(floors);
  const baths = labeled(lines, folded, /(nr\.?|numar) (de )?bai|bai\b/);
  if (baths) out.bathrooms = num(baths);
  else if (/\b(\d)\s*b[aă]i\b/i.test(text)) out.bathrooms = Number(text.match(/\b(\d)\s*b[aă]i\b/i)![1]);
  else if (/\bo baie\b|1 baie/i.test(text)) out.bathrooms = 1;
  out.heating = labeled(lines, folded, /(sistem|tip) (de )?incalzire|incalzire/);
  if (!out.heating) {
    if (/centrala (termica )?proprie|centrala de apartament/.test(all)) out.heating = "centrală proprie";
    else if (/termoficare|radet/.test(all)) out.heating = "termoficare";
    else if (/incalzire in pardoseala/.test(all)) out.heating = "încălzire în pardoseală";
  }
  out.condition = labeled(lines, folded, /stare( (imobil|proprietate|apartament))?\b|stadiu/);
  if (!out.condition) {
    if (/renovat recent|complet renovat|proaspat renovat/.test(all)) out.condition = "renovat";
    else if (/nou\b|bloc nou|constructie noua/.test(all)) out.condition = "nou";
    else if (/necesita renovare|de renovat/.test(all)) out.condition = "necesită renovare";
  }
  out.neighborhood = labeled(lines, folded, /cartier|zona\b/);
  out.publishedAddress = labeled(lines, folded, /adresa|strada/);
  out.availability = labeled(lines, folded, /disponibil(itate)?( din| de la)?|liber (de la|din)/);
  if (!out.availability && /liber imediat|disponibil imediat/.test(all)) out.availability = "imediat";
  out.agencyName = labeled(lines, folded, /agentie|agentia/);
  out.contactName = labeled(lines, folded, /persoana de contact|contact\b|proprietar\b/)
    ?.replace(/(?:\+?40|0)[\s.-]?7(?:[\s.-]?\d){8}/g, "")
    .replace(/[,;:\-–\s]+$/, "")
    .trim() || null;

  // Tipul vânzătorului: ce scrie explicit, altfel semnele din text.
  const seller = labeled(lines, folded, /tip (vanzator|ofertant)|ofertant|anunt (postat|publicat) de/);
  const s = fold(seller ?? "") + " " + all;
  if (/dezvoltator|ansamblu rezidential nou|direct de la dezvoltator/.test(s)) out.sellerType = "dezvoltator";
  else if (/agentie|agent imobiliar|consultant imobiliar|comision\b(?! 0| zero)/.test(fold(seller ?? "")) || (out.agencyName && !/proprietar/.test(fold(seller ?? "")))) out.sellerType = "agentie";
  else if (/proprietar|persoana fizica|fara comision|direct de la proprietar/.test(s)) out.sellerType = "proprietar";

  const vat = text.match(/[^.\n]*\bTVA\b[^.\n]*/i);
  if (vat) out.vatInfo = vat[0].trim().slice(0, 120);
  const com = text.match(/[^.\n]*\bcomision\b[^.\n]*/i);
  if (com) out.commissionInfo = com[0].trim().slice(0, 120);
  const dep = text.match(/[^.\n]*\b(garan[tț]ie|depozit|cau[tț]iune)\b[^.\n]*/i);
  if (dep) out.depositInfo = dep[0].trim().slice(0, 120);

  out.amenities = AMENITIES.filter(([re]) => re.test(text)).map(([, n]) => n);
  for (const k of Object.keys(out) as (keyof ExtraFields)[]) if (out[k] == null || (Array.isArray(out[k]) && !(out[k] as unknown[]).length)) delete out[k];
  return out;
}

/** Prețul pe m², rotunjit, dacă avem preț și suprafață. */
export const pricePerM2 = (price: number | null | undefined, area: number | string | null | undefined) => {
  const a = Number(area);
  return price && a > 0 ? Math.round(price / a) : null;
};

/** Păstrează doar câmpurile cunoscute, cu tipuri și lungimi sigure (vin din pagini străine sau din AI). */
export function sanitizeExtra(x: unknown): ExtraFields {
  if (!x || typeof x !== "object") return {};
  const o = x as Record<string, unknown>;
  const str = (v: unknown, max = 200) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
  const n = (v: unknown, a: number, b: number) => (typeof v === "number" && Number.isFinite(v) && v >= a && v <= b ? v : undefined);
  const list = (v: unknown, max = 30) =>
    Array.isArray(v) ? v.filter((s): s is string => typeof s === "string" && s.trim().length > 0).map((s) => s.trim().slice(0, 80)).slice(0, max) : undefined;
  const out: ExtraFields = {
    sellerType: o.sellerType === "proprietar" || o.sellerType === "agentie" || o.sellerType === "dezvoltator" ? o.sellerType : undefined,
    agencyName: str(o.agencyName, 120),
    contactName: str(o.contactName, 120),
    publishedAddress: str(o.publishedAddress),
    neighborhood: str(o.neighborhood, 120),
    builtAreaM2: n(o.builtAreaM2, 10, 5000),
    totalFloors: n(o.totalFloors, 0, 80),
    bathrooms: n(o.bathrooms, 0, 20),
    heating: str(o.heating, 120),
    condition: str(o.condition, 120),
    amenities: list(o.amenities),
    features: list(o.features),
    vatInfo: str(o.vatInfo),
    commissionInfo: str(o.commissionInfo),
    depositInfo: str(o.depositInfo),
    areaInfo: str(o.areaInfo, 500),
    availability: str(o.availability, 120),
    originalPrice: str(o.originalPrice, 60),
    photoUrls: Array.isArray(o.photoUrls) ? o.photoUrls.filter((u): u is string => typeof u === "string" && /^https?:\/\//.test(u)).slice(0, 30) : undefined,
  };
  for (const k of Object.keys(out) as (keyof ExtraFields)[]) if (out[k] === undefined || (Array.isArray(out[k]) && !(out[k] as unknown[]).length)) delete out[k];
  return out;
}
