import Link from "next/link";
import { searchListings, type ListingSort } from "@/lib/listings";
import { ListingCard } from "@/components/listing-card";
import { btnCls, inputCls } from "@/components/ui";
import { ActionForm, Submit } from "@/components/form";
import ListingsMap from "@/components/listings-map";
import { createAlert } from "@/app/actions/alerts";
import { getCurrentUser } from "@/lib/auth";
import { approxPosition, ROMANIA_CENTER } from "@/lib/geo";
import { BUCURESTI, COUNTIES, isCounty, isSector, placeText } from "@/lib/ro-geo";
import { LocationFilter } from "@/components/location-fields";
import { budgetOptions, formatPrice, type ListingMode } from "@/lib/text";
import { getLocale, titleMeta } from "@/lib/locale";
import { makeL } from "@/lib/i18n";

export function generateMetadata() {
  return titleMeta("Anunțuri", "Listings");
}

const num = (v: unknown) => (typeof v === "string" && /^\d+$/.test(v) ? Number(v) : undefined);
const str = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 60) : "");

const ROOMS = [
  { v: "", t: "" },
  { v: "1", t: "1" },
  { v: "2", t: "2" },
  { v: "3", t: "3" },
  { v: "4", t: "4+" },
];

const fld = "flex flex-col gap-1.5 text-[13px] font-bold text-ink-600";

/** Eticheta scurtă de pe pin: „118k €” sau „650 €”. */
function pinLabel(price: number) {
  return price >= 10000 ? `${Math.round(price / 1000)}k €` : `${price.toLocaleString("ro-RO")} €`;
}

export default async function Page({ searchParams }: PageProps<"/anunturi">) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  const locale = await getLocale();
  const L = makeL(locale);
  const mode: ListingMode = sp.tip === "inchiriere" ? "inchiriere" : "vanzare";
  const county = isCounty(sp.judet) ? sp.judet : undefined;
  const sector = county === BUCURESTI && isSector(sp.zona) ? sp.zona : undefined;
  const sort: ListingSort = sp.sort === "asc" || sp.sort === "desc" ? sp.sort : "noi";
  const q = str(sp.q);
  const filters = {
    mode,
    county,
    sector,
    rooms: num(sp.camere),
    maxPrice: num(sp.pretMax),
    minPrice: num(sp.pretMin),
    q: q || undefined,
    sort,
    userId: user?.id,
  };
  const results = await searchListings(filters);
  const hasFilters = Boolean(county || sector || filters.rooms || filters.maxPrice || filters.minPrice || q);
  const budgets = budgetOptions(mode, locale);

  // Linkurile păstrează restul filtrelor.
  const hrefWith = (changes: Record<string, string>) => {
    const p = new URLSearchParams();
    for (const [k, val] of Object.entries(sp)) if (typeof val === "string" && val) p.set(k, val);
    for (const [k, v] of Object.entries(changes)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    const s = p.toString();
    return s ? `/anunturi?${s}` : "/anunturi";
  };
  const roomsNow = filters.rooms ? String(Math.min(filters.rooms, 4)) : "";
  const pins = results.map((l) => {
    const [lat, lng] = approxPosition(l.id, l.county, l.sector);
    return { id: l.id, lat, lng, label: pinLabel(l.priceEur), title: l.title };
  });
  const countyInfo = COUNTIES.find((c) => c.name === county);
  const mapCenter: [number, number] = countyInfo ? [countyInfo.lat, countyInfo.lng] : ROMANIA_CENTER;
  const tab = (m: ListingMode, t: string) => (
    <Link
      href={hrefWith({ tip: m === "inchiriere" ? "inchiriere" : "", pretMax: "", pretMin: "" })}
      aria-current={mode === m ? "page" : undefined}
      className={`inline-flex min-h-[42px] items-center rounded-[10px] px-[18px] text-[15px] font-bold no-underline ${
        mode === m ? "bg-gold-100 text-gold-700" : "text-ink-600 hover:text-ink-900"
      }`}
    >
      {t}
    </Link>
  );

  return (
    <div>
      <section className="bleed -mt-8 border-b border-ink-200 bg-white py-4">
        <form className="flex flex-wrap items-end gap-2.5">
          <div className="flex gap-1 self-end rounded-xl bg-ink-50 p-1">
            {tab("vanzare", L("Cumpăr", "Buy"))}
            {tab("inchiriere", L("Închiriez", "Rent"))}
          </div>
          {mode === "inchiriere" && <input type="hidden" name="tip" value="inchiriere" />}
          <label className={`${fld} min-w-[180px] flex-[1_1_180px]`}>
            {L("Zonă sau cuvânt cheie", "Area or keyword")}
            <input name="q" defaultValue={q} placeholder={L("ex. Floreasca, metrou, balcon", "e.g. Floreasca, metro, balcony")} className={inputCls} />
          </label>
          <LocationFilter county={county} sector={sector} />
          <label className={`${fld} flex-[0_1_190px]`}>
            {mode === "inchiriere" ? L("Chirie", "Rent") : L("Buget", "Budget")}
            <select name="pretMax" defaultValue={filters.maxPrice ? String(filters.maxPrice) : ""} className={inputCls}>
              {budgets.map((b) => <option key={b.v} value={b.v}>{b.t}</option>)}
              {filters.maxPrice && !budgets.some((b) => b.v === String(filters.maxPrice)) && (
                <option value={filters.maxPrice}>{L("Până la", "Up to")} {formatPrice(filters.maxPrice, mode, locale)}</option>
              )}
            </select>
          </label>
          <label className={`${fld} flex-[0_1_170px]`}>
            {L("Sortează", "Sort")}
            <select name="sort" defaultValue={sort} className={inputCls}>
              <option value="noi">{L("Cele mai noi", "Newest")}</option>
              <option value="asc">{L("Preț crescător", "Price: low to high")}</option>
              <option value="desc">{L("Preț descrescător", "Price: high to low")}</option>
            </select>
          </label>
          {roomsNow && <input type="hidden" name="camere" value={roomsNow} />}
          {filters.minPrice && <input type="hidden" name="pretMin" value={filters.minPrice} />}
          <button className={btnCls("primary", "flex-[0_1_120px]")}>
            <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6}>
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-4-4" />
            </svg>
            {L("Caută", "Search")}
          </button>
        </form>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[13px] font-bold text-ink-600">{L("Camere", "Rooms")}</span>
          {ROOMS.map((r) => (
            <Link
              key={r.v}
              href={hrefWith({ camere: r.v })}
              aria-current={roomsNow === r.v ? "true" : undefined}
              className={`inline-flex min-h-[42px] items-center rounded-full border-[1.5px] px-4 text-sm font-semibold no-underline ${
                roomsNow === r.v ? "border-ink-900 bg-ink-900 text-white" : "border-ink-300 bg-white text-ink-900 hover:border-navy-700"
              }`}
            >
              {r.t || L("Oricâte", "Any")}
            </Link>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-start gap-6 pt-6">
        <div className="min-w-0 flex-[999_1_560px]">
          <h1 className="text-[26px] font-extrabold">
            {mode === "inchiriere" ? L("Locuințe de închiriat", "Homes for rent") : L("Locuințe de vânzare", "Homes for sale")}
            {county
              ? ` ${L("în", "in")} ${placeText({ county, locality: null, sector: sector ?? null }, locale)}`
              : L(", direct de la proprietari", ", straight from the owners")}
          </h1>
          <p className="mb-5 mt-1.5 text-ink-600">
            {results.length}{" "}
            {results.length === 1 ? L("anunț verificat", "verified listing") : L("anunțuri verificate", "verified listings")} ·{" "}
            {L("fără comision", "no commission")}
          </p>
          {results.length === 0 ? (
            <div className="rounded-[20px] border-[1.5px] border-dashed border-ink-300 p-10 text-center">
              <h2 className="mb-2 text-xl font-bold">
                {hasFilters ? L("Niciun anunț pentru filtrele alese", "No listings match these filters") : L("Primele anunțuri verificate apar în curând", "The first verified listings are coming soon")}
              </h2>
              <p className="mb-4 text-ink-600">
                {hasFilters ? L("Încearcă altă zonă sau un buget mai mare.", "Try another area or a higher budget.") : L("Verificăm fiecare proprietar înainte să publice.", "We verify every owner before they publish.")}
              </p>
              {hasFilters && <Link href={mode === "inchiriere" ? "/anunturi?tip=inchiriere" : "/anunturi"} className={btnCls("primary")}>{L("Șterge filtrele", "Clear filters")}</Link>}
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-[18px]">
              {results.map((l) => <ListingCard key={l.id} l={l} />)}
            </div>
          )}

          <div className="mt-6 rounded-2xl bg-gold-50 px-5 py-4 text-gold-800">
            {user ? (
              <ActionForm action={createAlert} className="flex flex-wrap items-center justify-between gap-3">
                <span><b>{L("Nu ai găsit încă?", "Not found it yet?")}</b> {L("Primești pe e-mail anunțurile noi pentru această căutare.", "Get new listings for this search by e-mail.")}</span>
                <input type="hidden" name="mode" value={mode} />
                <input type="hidden" name="judet" value={county ?? ""} />
                <input type="hidden" name="zona" value={sector ?? ""} />
                <input type="hidden" name="camere" value={roomsNow} />
                <input type="hidden" name="pretMax" value={filters.maxPrice ?? ""} />
                <input type="hidden" name="q" value={q} />
                <Submit variant="accent">{L("Anunță-mă pe e-mail", "E-mail me new listings")}</Submit>
              </ActionForm>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span><b>{L("Nu ai găsit încă?", "Not found it yet?")}</b> {L("Fă-ți cont și primești pe e-mail anunțurile noi din zona ta.", "Create an account and get new listings in your area by e-mail.")}</span>
                <Link href={`/cont/autentificare?next=${encodeURIComponent(hrefWith({}))}`} className={btnCls("accent")}>
                  {L("Anunță-mă pe e-mail", "E-mail me new listings")}
                </Link>
              </div>
            )}
          </div>
        </div>

        <aside aria-label={L("Hartă", "Map")} className="sticky top-4 flex-[1_1_360px]">
          <div className="relative h-[620px] overflow-hidden rounded-[20px] bg-ink-100">
            <ListingsMap pins={pins} center={mapCenter} zoom={county ? 11 : 7} />
          </div>
          <p className="mt-2 text-[13px] text-ink-600">
            {L(
              "Apasă pe un preț ca să deschizi anunțul. Pozițiile sunt aproximative (zona orașului sau a sectorului); adresa exactă o afli de la proprietar.",
              "Tap a price to open the listing. Locations are approximate (town or sector area); the owner gives you the exact address.",
            )}
          </p>
        </aside>
      </div>
    </div>
  );
}
