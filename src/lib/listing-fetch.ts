import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import sharp from "sharp";
import { isPrivateIp, parseListingHtml, type ImportedListing } from "./listing-import";
import { processPhoto, type ProcessedPhoto } from "./photos";
import { imageMime, MAX_PHOTOS } from "./files";
import { SITE_URL } from "./site";
import { robotsAllows } from "./robots";

const UA = `ProprietariVerificati/1.0 (+${SITE_URL}; un singur anunt, la cererea proprietarului)`;
const MAX_HTML_BYTES = 3 * 1024 * 1024;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

/** Linkul e o adresă https publică? Refuză IP-uri locale, porturi neobișnuite și date de autentificare în link (SSRF). */
export async function checkPublicUrl(raw: string): Promise<URL> {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    throw new Error("Linkul nu e valid.");
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Linkul trebuie să înceapă cu https://.");
  if (u.username || u.password) throw new Error("Linkul nu poate conține utilizator sau parolă.");
  if (u.port && u.port !== "443" && u.port !== "80") throw new Error("Linkul folosește un port neobișnuit.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (/^localhost$|\.local$|\.internal$|\.localhost$/i.test(host)) throw new Error("Linkul nu e o adresă publică.");
  const ips = isIP(host) ? [host] : (await lookup(host, { all: true, verbatim: true }).catch(() => [])).map((a) => a.address);
  if (!ips.length) throw new Error("Nu am găsit site-ul din link.");
  if (ips.some(isPrivateIp)) throw new Error("Linkul nu e o adresă publică.");
  return u;
}

/** GET cu verificarea fiecărei redirecționări, limită de timp și de mărime. */
async function safeGet(raw: string, maxBytes: number, accept: string, timeoutMs: number): Promise<{ body: Buffer; type: string; url: string }> {
  let url = (await checkPublicUrl(raw)).href;
  for (let hop = 0; hop < 4; hop++) {
    const r = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "user-agent": UA, accept, "accept-language": "ro-RO,ro;q=0.9,en;q=0.5" },
    });
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
      url = (await checkPublicUrl(new URL(r.headers.get("location")!, url).href)).href;
      continue;
    }
    if (!r.ok) throw new Error(`Site-ul a răspuns cu ${r.status}${r.status === 403 || r.status === 429 ? " (blochează citirea automată)" : ""}.`);
    const len = Number(r.headers.get("content-length") ?? 0);
    if (len > maxBytes) throw new Error("Răspunsul e prea mare.");
    const reader = r.body?.getReader();
    const chunks: Buffer[] = [];
    let size = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > maxBytes) {
          await reader.cancel();
          throw new Error("Răspunsul e prea mare.");
        }
        chunks.push(Buffer.from(value));
      }
    }
    return { body: Buffer.concat(chunks), type: r.headers.get("content-type") ?? "", url };
  }
  throw new Error("Prea multe redirecționări.");
}

export type ImportResult = {
  data: ImportedListing;
  photos: { photo: ProcessedPhoto; sourceUrl: string }[];
  note: string;
  status: "ok" | "partial";
};

/** Eroare de citire: „blocked” când site-ul refuză (403/429, robots.txt), „error” în rest. */
export class ImportError extends Error {
  constructor(message: string, readonly kind: "blocked" | "error") {
    super(message);
  }
}

/** robots.txt al site-ului permite citirea paginii? Dacă robots.txt lipsește sau nu răspunde, da. */
async function robotsPermit(u: URL): Promise<boolean> {
  try {
    const r = await safeGet(`${u.protocol}//${u.host}/robots.txt`, 512 * 1024, "text/plain", 5000);
    return robotsAllows(r.body.toString("utf8"), UA, u.pathname + u.search);
  } catch {
    return true;
  }
}

/**
 * Citește O pagină de anunț (linkul lipit de echipă) și descarcă pozele mari din ea.
 * Nu urmărește alte linkuri și nu parcurge liste de anunțuri.
 */
export async function importListingFromUrl(raw: string): Promise<ImportResult> {
  let page: { body: Buffer; type: string; url: string };
  try {
    const u = await checkPublicUrl(raw);
    if (!(await robotsPermit(u))) throw new ImportError("robots.txt al site-ului nu permite citirea automată a acestei pagini", "blocked");
    page = await safeGet(u.href, MAX_HTML_BYTES, "text/html,application/xhtml+xml", 15000);
  } catch (e) {
    if (e instanceof ImportError) throw e;
    const msg = e instanceof Error ? e.message : "eroare";
    throw new ImportError(msg.replace(/\.$/, ""), /403|429|blochează/.test(msg) ? "blocked" : "error");
  }
  if (!/html|xml/i.test(page.type)) throw new ImportError("Linkul nu duce la o pagină web", "error");
  const data = parseListingHtml(page.body.toString("utf8"), page.url);

  const photos: { photo: ProcessedPhoto; sourceUrl: string }[] = [];
  const seen: string[] = [];
  let skipped = 0;
  const queue = data.photoUrls.slice(0, 30);
  while (queue.length && photos.length < MAX_PHOTOS) {
    const batch = queue.splice(0, 4);
    const got = await Promise.all(
      batch.map(async (u) => {
        try {
          const img = await safeGet(u, MAX_IMAGE_BYTES, "image/avif,image/webp,image/jpeg,image/png,*/*;q=0.5", 15000);
          let buf = img.body;
          if (!imageMime(buf)) {
            // AVIF sau alt format: îl convertim, dacă sharp îl poate citi.
            buf = await sharp(buf, { limitInputPixels: 80_000_000 }).jpeg().toBuffer();
          }
          const { width = 0, height = 0 } = await sharp(buf).metadata();
          // Logouri, iconițe și miniaturi: nu sunt poze ale locuinței.
          if (Math.min(width, height) < 300) return null;
          return { photo: await processPhoto(buf), sourceUrl: u };
        } catch {
          skipped++;
          return null;
        }
      }),
    );
    for (const g of got) {
      if (!g || photos.length >= MAX_PHOTOS) continue;
      // Aceeași poză în altă mărime (dHash aproape identic).
      if (seen.some((h) => hammingStr(h, g.photo.dhash) <= 4)) continue;
      seen.push(g.photo.dhash);
      photos.push(g);
    }
  }
  const missing = (["title", "description", "priceEur", "rooms", "areaM2"] as const).filter((k) => data[k] == null);
  const note = [
    `citit ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`,
    `${photos.length} poze preluate${skipped ? `, ${skipped} nu s-au putut descărca` : ""}`,
    missing.length ? `negăsite: ${missing.join(", ")}` : null,
    data.place ? `zona din anunț: ${data.place}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const status = missing.length === 0 && photos.length >= 3 ? "ok" : "partial";
  return { data, photos, note, status };
}

const hammingStr = (a: string, b: string) => [...a].reduce((n, c, i) => n + (c === b[i] ? 0 : 1), 0);
