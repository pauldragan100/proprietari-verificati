// Citirea unui singur anunț de pe alt site, pentru precompletare (fără server, ușor de testat).
// Se folosește doar de echipă, la cererea unui proprietar care a fost de acord, pentru UN link lipit manual.

import type { ListingMode } from "./text";
import { labeledFacts, type ExtraFields } from "./listing-facts";

export type ImportedListing = {
  title: string | null;
  description: string | null;
  priceEur: number | null;
  mode: ListingMode | null;
  rooms: number | null;
  areaM2: number | null;
  floor: string | null;
  yearBuilt: number | null;
  kind: "apartament" | "casa" | null;
  locality: string | null;
  /** Ce s-a găsit despre zonă (stradă, cartier), doar ca ajutor pentru echipă. */
  place: string | null;
  photoUrls: string[];
  /** Câmpurile detaliate (băi, încălzire, stare, dotări, vânzător…). */
  extra: ExtraFields;
};

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENT[e.toLowerCase()] ?? m;
  });
}

const clean = (s: unknown): string | null => {
  if (typeof s !== "string") return null;
  const t = decodeEntities(s.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " "))
    .replace(/[ \t ]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return t || null;
};

/** „118.000”, „118 000”, „1,250.50” → număr întreg de euro. */
export function parseAmount(s: unknown): number | null {
  if (typeof s === "number") return Number.isFinite(s) && s > 0 ? Math.round(s) : null;
  if (typeof s !== "string") return null;
  const m = s.replace(/ /g, " ").match(/\d[\d .,]*/);
  if (!m) return null;
  let t = m[0].trim().replace(/\s/g, "");
  // Zecimale: ultimul separator urmat de exact 1–2 cifre.
  const dec = t.match(/[.,](\d{1,2})$/);
  if (dec) t = t.slice(0, -dec[0].length);
  const n = Number(t.replace(/[.,]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function metaTags(html: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const key = tag.match(/\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    const val = tag.match(/\bcontent\s*=\s*"([^"]*)"/i)?.[1] ?? tag.match(/\bcontent\s*=\s*'([^']*)'/i)?.[1];
    if (!key || val === undefined) continue;
    out.set(key, [...(out.get(key) ?? []), decodeEntities(val)]);
  }
  return out;
}

/** Toate obiectele din blocurile JSON-LD, inclusiv cele din @graph și din liste. */
export function jsonLdObjects(html: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const walk = (v: unknown, depth: number) => {
    if (depth > 6 || !v || typeof v !== "object") return;
    if (Array.isArray(v)) return v.forEach((x) => walk(x, depth + 1));
    const o = v as Record<string, unknown>;
    out.push(o);
    for (const k of ["@graph", "mainEntity", "itemOffered", "offers", "about"]) if (k in o) walk(o[k], depth + 1);
  };
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(m[1].trim()), 0);
    } catch {
      /* JSON-LD stricat: îl ignorăm */
    }
  }
  return out;
}

const typesOf = (o: Record<string, unknown>) => [o["@type"]].flat().map((t) => String(t ?? "").toLowerCase());

function imageList(v: unknown): string[] {
  if (!v) return [];
  if (typeof v === "string") return [v];
  if (Array.isArray(v)) return v.flatMap(imageList);
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    return imageList(o.contentUrl ?? o.url);
  }
  return [];
}

/** Numărul de camere, suprafața, etajul și anul, căutate în text (titlu + descriere + pagina fără etichete). */
export function specsFromText(text: string) {
  const t = text.toLowerCase();
  let rooms: number | null = null;
  if (/\bgarsonier[aăe]/.test(t)) rooms = 1;
  const r = t.match(/\b(\d{1,2})\s*(?:camere|cam\.?\b|rooms?\b)/) ?? t.match(/\b(o|una|dou[aă]|trei|patru|cinci)\s+camere\b/);
  if (r) {
    const words: Record<string, number> = { o: 1, una: 1, "două": 2, doua: 2, trei: 3, patru: 4, cinci: 5 };
    const n = words[r[1]] ?? Number(r[1]);
    if (n >= 1 && n <= 10) rooms = n;
  }
  const a =
    t.match(/suprafa[tț][aă] util[aă][^\d]{0,20}(\d{1,4}(?:[.,]\d{1,2})?)/) ??
    t.match(/(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:m²|m2|mp\b|m\.p\.|sqm)/);
  const area = a ? Number(a[1].replace(",", ".")) : null;
  const f = t.match(/\betaj(?:ul)?\s*:?\s*(parter|demisol|mansard[aă]|\d{1,2}(?:\s*\/\s*\d{1,2})?)/);
  const floor = f ? f[1].replace(/\s+/g, "") : null;
  const y = t.match(/\b(?:an(?:ul)? (?:de )?construc[tț]ie[i]?|construit [îi]n|bloc din)\D{0,6}((?:18|19|20)\d{2})\b/);
  const year = y ? Number(y[1]) : null;
  return {
    rooms,
    areaM2: area && area >= 10 && area <= 2000 ? area : null,
    floor,
    yearBuilt: year && year >= 1850 && year <= 2030 ? year : null,
  };
}

/** Prețul în euro, dacă textul îl dă clar („118.000 €”, „EUR 650”, „650 euro/lună”). */
export function priceFromText(text: string): number | null {
  const m =
    text.match(/(\d{1,3}(?:[.\s ]\d{3})+|\d{2,7})\s*(?:€|eur\b|euro\b)/i) ?? text.match(/(?:€|eur\b|euro\b)\s*(\d{1,3}(?:[.\s ]\d{3})+|\d{2,7})/i);
  return m ? parseAmount(m[1]) : null;
}

/** Linkurile de imagini găsite în HTML (atribute și JSON încorporat), absolute, fără duplicate. */
function htmlImageUrls(html: string, base: URL): string[] {
  const found: string[] = [];
  const re = /(https?:)?\/\/[^\s"'<>()\\]+?\.(?:jpe?g|webp|png)(?:\?[^\s"'<>()\\]*)?(?=["'\s<>()\\])/gi;
  for (const m of html.replace(/\\\//g, "/").matchAll(re)) found.push(m[0]);
  return found.flatMap((u) => {
    try {
      return [new URL(u, base).href];
    } catch {
      return [];
    }
  });
}

const looksLikeIcon = (u: string) => /logo|icon|sprite|avatar|placeholder|favicon|badge|banner|flag|thumb_?\d{2}\b|\/static\/|\/assets\//i.test(u);

export function parseListingHtml(html: string, pageUrl: string): ImportedListing {
  const base = new URL(pageUrl);
  const meta = metaTags(html);
  const first = (k: string) => meta.get(k)?.[0] ?? null;
  const ld = jsonLdObjects(html);
  const isListing = (o: Record<string, unknown>) =>
    typesOf(o).some((t) => /product|offer|apartment|house|residence|realestatelisting|accommodation|place|singlefamily/.test(t));
  const main = ld.find((o) => isListing(o) && (o.name || o.description)) ?? null;
  const offer = ld.find((o) => typesOf(o).some((t) => t.includes("offer")) && (o.price ?? o.lowPrice) != null) ?? null;
  const currency = String(offer?.priceCurrency ?? first("product:price:currency") ?? first("og:price:currency") ?? "").toUpperCase();

  const pageTitle = clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
  const title = clean(main?.name) ?? clean(first("og:title")) ?? pageTitle;
  const description = clean(main?.description) ?? clean(first("og:description")) ?? clean(first("description"));

  const bodyText = clean(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<\/(p|div|li|h\d|tr|dd|dt|span)>/gi, "$&\n"),
  ) ?? "";
  const lead = [title, description].filter(Boolean).join("\n");

  let priceEur: number | null = null;
  if (offer && (!currency || currency === "EUR")) priceEur = parseAmount(offer.price ?? offer.lowPrice);
  if (!priceEur) {
    const metaPrice = first("product:price:amount") ?? first("og:price:amount");
    if (metaPrice && (!currency || currency === "EUR")) priceEur = parseAmount(metaPrice);
  }
  priceEur ??= priceFromText(lead) ?? priceFromText(bodyText.slice(0, 20000));

  const fromLead = specsFromText(lead);
  const fromBody = specsFromText(bodyText.slice(0, 40000));
  const ldRooms = parseAmount(main?.numberOfRooms ?? (main?.numberOfBedrooms != null ? Number(main.numberOfBedrooms) + 1 : null));
  const floorSize = main?.floorSize as Record<string, unknown> | undefined;
  const ldArea = floorSize ? Number(String(floorSize.value ?? "").replace(",", ".")) || null : null;

  const ldBaths = parseAmount(main?.numberOfBathroomsTotal ?? main?.numberOfFullBathrooms ?? null);
  const ldAmenities = [main?.amenityFeature].flat().flatMap((a) => (a && typeof a === "object" ? [clean((a as Record<string, unknown>).name)] : typeof a === "string" ? [a] : [])).filter((x): x is string => Boolean(x)).slice(0, 30);
  const where = `${pageUrl}\n${lead}`.toLowerCase();
  const mode: ListingMode | null = /inchiri|închiri|de-inchiriat|chirie|for-rent|\/rent/.test(where)
    ? "inchiriere"
    : /v[aâ]nzare|de-vanzare|v[aâ]nd\b|for-sale/.test(where)
      ? "vanzare"
      : null;
  const kind = /\b(cas[aă]|vil[aă])(?![a-zăâîșț])|\/case|casa-|house/.test(where) ? "casa" : /apartament|garsonier|\/apartamente|apartment|flat/.test(where) ? "apartament" : null;

  const address = (main?.address ?? ld.find((o) => o.address)?.address) as Record<string, unknown> | string | undefined;
  const locality = typeof address === "object" && address ? clean(address.addressLocality) : null;
  const place =
    typeof address === "string"
      ? clean(address)
      : address
        ? [address.streetAddress, address.addressLocality, address.addressRegion].map(clean).filter(Boolean).join(", ") || null
        : null;

  // Pozele: întâi cele declarate (JSON-LD, og:image), apoi cele mari din pagină.
  const declared = [...imageList(main?.image), ...ld.flatMap((o) => (o === main ? [] : imageList(o.image))), ...(meta.get("og:image") ?? []), ...(meta.get("og:image:url") ?? [])];
  const candidates = [...declared, ...htmlImageUrls(html, base)];
  const seen = new Set<string>();
  const photoUrls: string[] = [];
  for (const raw of candidates) {
    let u: URL;
    try {
      u = new URL(decodeEntities(raw), base);
    } catch {
      continue;
    }
    if (u.protocol !== "https:" && u.protocol !== "http:") continue;
    // Aceeași poză în mărimi diferite: cheia fără parametri.
    const key = u.host + u.pathname.replace(/[_-]?\d{2,4}x\d{2,4}/g, "");
    if (seen.has(key) || looksLikeIcon(u.href)) continue;
    seen.add(key);
    photoUrls.push(u.href);
    if (photoUrls.length >= 30) break;
  }

  return {
    title: title ? title.slice(0, 100) : null,
    description: description ? description.slice(0, 5000) : null,
    priceEur,
    mode,
    rooms: fromLead.rooms ?? (ldRooms && ldRooms <= 10 ? ldRooms : null) ?? fromBody.rooms,
    areaM2: fromLead.areaM2 ?? (ldArea && ldArea >= 10 && ldArea <= 2000 ? ldArea : null) ?? fromBody.areaM2,
    floor: fromLead.floor ?? fromBody.floor,
    yearBuilt: fromLead.yearBuilt ?? fromBody.yearBuilt,
    kind,
    locality,
    place,
    photoUrls,
    extra: {
      ...labeledFacts(`${lead}\n${bodyText.slice(0, 40000)}`),
      ...(place ? { publishedAddress: place } : {}),
      ...(ldBaths ? { bathrooms: ldBaths } : {}),
      ...(ldAmenities.length ? { amenities: ldAmenities } : {}),
      ...(photoUrls.length ? { photoUrls } : {}),
      ...(offer && currency && currency !== "EUR" && offer.price ? { originalPrice: `${offer.price} ${currency}` } : {}),
    },
  };
}

/** Adresă IP care nu e pe internetul public (rețea locală, loopback, metadate cloud etc.). */
export function isPrivateIp(ip: string): boolean {
  const v4 = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(v4)) {
    const [a, b] = v4.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  const x = ip.toLowerCase();
  return x === "::" || x === "::1" || /^f[cd]/.test(x) || /^fe[89ab]/.test(x) || /^ff/.test(x) || x.startsWith("64:ff9b") || x.startsWith("2001:db8");
}

/* ---------- Text lipit de echipă (copiat din anunțul proprietarului) ---------- */

export type PastedListing = Omit<ImportedListing, "photoUrls" | "place"> & {
  county: string | null;
  sector: string | null;
  /** Prețul găsit în altă monedă decât euro (nu îl convertim). */
  otherCurrencyPrice: string | null;
  ownerName: string | null;
  ownerPhone: string | null;
  notes: string[];
};

const foldRo = (t: string) =>
  t.toLowerCase().replace(/[ăâ]/g, "a").replace(/î/g, "i").replace(/[șş]/g, "s").replace(/[țţ]/g, "t");

/** Județul, sectorul și localitatea pomenite în text („Sector 1”, „Cluj-Napoca”, „jud. Iași”). */
export function placeFromText(text: string, counties: { name: string; seat: string }[]): { county: string | null; sector: string | null; locality: string | null } {
  const t = foldRo(text);
  const sec = t.match(/\bsector(?:ul)?\s*([1-6])\b/);
  if (sec) return { county: "București", sector: `Sector ${sec[1]}`, locality: "București" };
  if (/\bbucuresti\b/.test(t)) return { county: "București", sector: null, locality: "București" };
  const has = (w: string) => new RegExp(`(^|[^a-z])${foldRo(w).replace(/[-\s]+/g, "[-\\s]+")}($|[^a-z])`).test(t);
  // Întâi reședințele (mai precise), apoi „jud. X” sau numele județului.
  for (const c of counties) if (c.name !== "București" && c.seat !== c.name && has(c.seat)) return { county: c.name, sector: null, locality: c.seat };
  for (const c of counties) if (c.name !== "București" && (new RegExp(`jud(?:etul|\\.)?\\s*${foldRo(c.name)}`).test(t) || has(c.name)))
    return { county: c.name, sector: null, locality: c.seat === c.name ? c.seat : null };
  return { county: null, sector: null, locality: null };
}

/** Telefonul de mobil din text, normalizat 07xxxxxxxx. */
export function phoneFromText(text: string): string | null {
  const m = text.match(/(?:\+?40|0)[\s.-]?7(?:[\s.-]?\d){8}/);
  if (!m) return null;
  const d = m[0].replace(/\D/g, "").replace(/^40/, "0");
  return /^07\d{8}$/.test(d) ? d : null;
}

/**
 * Citire fără AI a textului lipit: primul rând ca titlu, restul ca descriere, plus preț, camere, suprafață,
 * etaj, an, zonă și telefon găsite cu reguli simple. E rezerva când nu e setată cheia ANTHROPIC_API_KEY.
 */
export function parsePastedText(raw: string, counties: { name: string; seat: string }[]): PastedListing {
  const text = raw.replace(/\r/g, "").replace(/[ \t ]+/g, " ").trim();
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const title = lines.find((l) => l.length >= 10 && l.length <= 120 && !/^(acas[aă]|anun[tț]uri|imobiliare|meniu|home)\b/i.test(l)) ?? null;
  // Descrierea: textul fără rândul folosit ca titlu.
  const rest = title ? lines.filter((l) => l !== title).join("\n") : text;
  const description = rest.length >= 80 ? rest.slice(0, 5000) : null;
  const specs = specsFromText(text);
  const eur = priceFromText(text);
  const ron = eur ? null : text.match(/(\d{1,3}(?:[.\s]\d{3})+|\d{3,7})\s*(?:lei|ron)\b/i)?.[0] ?? null;
  const t = text.toLowerCase();
  const mode: ListingMode | null = /[îi]nchiri|chiri[ea]|de [îi]nchiriat/.test(t) ? "inchiriere" : /v[aâ]nzare|v[aâ]nd\b|de v[aâ]nzare/.test(t) ? "vanzare" : null;
  const kind = /\b(cas[aă]|vil[aă])(?![a-zăâîșț])/.test(t) ? "casa" : /apartament|garsonier/.test(t) ? "apartament" : null;
  const place = placeFromText(text, counties);
  const facts = labeledFacts(text);
  // Numele de contact devine numele proprietarului doar dacă anunțul nu e al unei agenții.
  const contact = facts.sellerType !== "agentie" && facts.contactName && /^[\p{L}\s.'-]{3,60}$/u.test(facts.contactName) ? facts.contactName : null;
  const notes = ["citit fără AI: verifică fiecare câmp"];
  if (ron) notes.push(`preț găsit în lei (${ron}), necompletat`);
  return {
    title: title ? title.slice(0, 100) : null,
    description,
    priceEur: eur,
    mode,
    rooms: specs.rooms,
    areaM2: specs.areaM2,
    floor: specs.floor,
    yearBuilt: specs.yearBuilt,
    kind,
    locality: place.locality,
    county: place.county,
    sector: place.sector,
    otherCurrencyPrice: ron,
    ownerName: contact,
    ownerPhone: facts.sellerType === "agentie" ? null : phoneFromText(text),
    notes,
    extra: { ...facts, ...(ron ? { originalPrice: ron } : {}) },
  };
}
