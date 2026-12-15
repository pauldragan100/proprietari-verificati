import { getCurrentUser, audit } from "@/lib/auth";
import { searchStaged, stagedFiltersFrom } from "@/lib/staged";
import { pricePerM2 } from "@/lib/listing-facts";
import { CONSENT_METHODS } from "@/lib/staged-rules";
import { toCsv, toXlsx, type Cell } from "@/lib/sheet";
import { SITE_URL } from "@/lib/site";

const STATUS: Record<string, string> = { draft: "în lucru", invited: "link trimis", claimed: "preluat", cancelled: "anulat" };
const EXTRACT: Record<string, string> = { ok: "complet", partial: "parțial", blocked: "blocat de site", error: "eroare", text: "din text lipit", manual: "manual" };

/** Exportul istoricului (aceleași filtre ca pagina): CSV sau Excel. Doar pentru admin cu 2FA. */
export async function GET(req: Request) {
  const u = await getCurrentUser();
  if (!u || u.role !== "admin" || !u.totpEnabled) return new Response("Not found", { status: 404 });
  const url = new URL(req.url);
  const format = url.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  const rows = await searchStaged(stagedFiltersFrom(Object.fromEntries(url.searchParams)), 5000);
  const header = [
    "ID", "Creat", "Portal", "Link sursă", "Extragere", "Status", "Anunț pe site", "Titlu", "Tip", "Tranzacție", "Preț (EUR)", "EUR/m²",
    "Preț în altă monedă", "Camere", "Suprafață utilă", "Suprafață construită", "Etaj", "Etaje clădire", "An construcție", "Băi",
    "Încălzire", "Stare", "Dotări", "Județ", "Localitate", "Sector", "Cartier / zonă", "Adresa (internă)", "Adresa publicată",
    "Tip vânzător", "Agenție", "Proprietar", "Telefon proprietar", "E-mail proprietar", "Data acordului", "Cum și-a dat acordul",
    "Ce a acceptat", "Disponibilitate", "TVA", "Comision", "Garanție", "Poze",
  ];
  const nd = (v: Cell) => (v == null || v === "" ? "Nedisponibil" : v);
  const data: Cell[][] = rows.map((s) => {
    const e = s.extra ?? {};
    return [
      s.id, new Date(s.createdAt).toISOString().slice(0, 10), s.portal ?? "manual", s.sourceUrl, EXTRACT[s.extractStatus ?? "manual"],
      STATUS[s.status], s.listingId ? `${SITE_URL}/anunturi/${s.listingId}` : null, s.title, s.kind, s.mode === "inchiriere" ? "închiriere" : "vânzare",
      s.priceEur, pricePerM2(s.priceEur, s.areaM2), e.originalPrice, s.rooms, s.areaM2 ? Number(s.areaM2) : null, e.builtAreaM2, s.floor, e.totalFloors,
      s.yearBuilt, e.bathrooms, e.heating, e.condition, e.amenities?.join(", "), s.county, s.locality, s.sector, e.neighborhood, s.address,
      e.publishedAddress, e.sellerType, e.agencyName, s.ownerName, s.ownerPhone, s.ownerEmail,
      s.consentOn ? new Date(s.consentOn).toISOString().slice(0, 10) : null,
      s.consentMethod ? CONSENT_METHODS[s.consentMethod as keyof typeof CONSENT_METHODS] : null, s.consentNote,
      e.availability, e.vatInfo, e.commissionInfo, e.depositInfo, s.photoCount,
    ].map(nd);
  });
  await audit(u.id, "pregatit.export", format, { randuri: rows.length });
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "xlsx")
    return new Response(new Uint8Array(toXlsx("Anunturi pregatite", header, data)), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="anunturi-pregatite-${stamp}.xlsx"`,
        "cache-control": "private, no-store",
      },
    });
  return new Response(toCsv(header, data), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="anunturi-pregatite-${stamp}.csv"`, "cache-control": "private, no-store" },
  });
}
