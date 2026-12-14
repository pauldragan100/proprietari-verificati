import Link from "next/link";
import { searchListings, type ListingSort } from "@/lib/listings";
import { ListingCard } from "@/components/listing-card";
import { btnCls, inputCls } from "@/components/ui";
import { ActionForm, Submit } from "@/components/form";
import ListingsMap from "@/components/listings-map";
import { createAlert } from "@/app/actions/alerts";
import { getCurrentUser } from "@/lib/auth";
import { approxPosition, BUCHAREST_CENTER } from "@/lib/geo";
import { BUDGETS, RENT_BUDGETS, SECTORS, type ListingMode } from "@/lib/text";

export const metadata = { title: "Anunțuri" };

const num = (v: unknown) => (typeof v === "string" && /^\d+$/.test(v) ? Number(v) : undefined);
const str = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 60) : "");

const ROOMS = [
  { v: "", t: "Oricâte" },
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
  const mode: ListingMode = sp.tip === "inchiriere" ? "inchiriere" : "vanzare";
  const sector = typeof sp.zona === "string" && (SECTORS as readonly string[]).includes(sp.zona) ? sp.zona : undefined;
  const sort: ListingSort = sp.sort === "asc" || sp.sort === "desc" ? sp.sort : "noi";
  const q = str(sp.q);
  const filters = {
    mode,
    sector,
    rooms: num(sp.camere),
    maxPrice: num(sp.pretMax),
    minPrice: num(sp.pretMin),
    q: q || undefined,
    sort,
    userId: user?.id,
  };
  const results = await searchListings(filters);
  const hasFilters = Boolean(sector || filters.rooms || filters.maxPrice || filters.minPrice || q);
  const budgets = mode === "inchiriere" ? RENT_BUDGETS : BUDGETS;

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
    const [lat, lng] = approxPosition(l.id, l.sector);
    return { id: l.id, lat, lng, label: pinLabel(l.priceEur), title: l.title };
  });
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
            {tab("vanzare", "Cumpăr")}
            {tab("inchiriere", "Închiriez")}
          </div>
          {mode === "inchiriere" && <input type="hidden" name="tip" value="inchiriere" />}
          <label className={`${fld} min-w-[180px] flex-[1_1_180px]`}>
            Zonă sau cuvânt cheie
            <input name="q" defaultValue={q} placeholder="ex. Floreasca, metrou, balcon" className={inputCls} />
          </label>
          <label className={`${fld} flex-[0_1_150px]`}>
            Sector
            <select name="zona" defaultValue={sector ?? ""} className={inputCls}>
              <option value="">Toate</option>
              {SECTORS.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className={`${fld} flex-[0_1_190px]`}>
            {mode === "inchiriere" ? "Chirie" : "Buget"}
            <select name="pretMax" defaultValue={filters.maxPrice ? String(filters.maxPrice) : ""} className={inputCls}>
              {budgets.map((b) => <option key={b.v} value={b.v}>{b.t}</option>)}
              {filters.maxPrice && !budgets.some((b) => b.v === String(filters.maxPrice)) && (
                <option value={filters.maxPrice}>Până la {filters.maxPrice.toLocaleString("ro-RO")} €</option>
              )}
            </select>
          </label>
          <label className={`${fld} flex-[0_1_170px]`}>
            Sortează
            <select name="sort" defaultValue={sort} className={inputCls}>
              <option value="noi">Cele mai noi</option>
              <option value="asc">Preț crescător</option>
              <option value="desc">Preț descrescător</option>
            </select>
          </label>
          {roomsNow && <input type="hidden" name="camere" value={roomsNow} />}
          {filters.minPrice && <input type="hidden" name="pretMin" value={filters.minPrice} />}
          <button className={btnCls("primary", "flex-[0_1_120px]")}>
            <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6}>
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-4-4" />
            </svg>
            Caută
          </button>
        </form>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[13px] font-bold text-ink-600">Camere</span>
          {ROOMS.map((r) => (
            <Link
              key={r.v}
              href={hrefWith({ camere: r.v })}
              aria-current={roomsNow === r.v ? "true" : undefined}
              className={`inline-flex min-h-[42px] items-center rounded-full border-[1.5px] px-4 text-sm font-semibold no-underline ${
                roomsNow === r.v ? "border-ink-900 bg-ink-900 text-white" : "border-ink-300 bg-white text-ink-900 hover:border-navy-700"
              }`}
            >
              {r.t}
            </Link>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-start gap-6 pt-6">
        <div className="min-w-0 flex-[999_1_560px]">
          <h1 className="text-[26px] font-extrabold">
            {mode === "inchiriere" ? "Locuințe de închiriat" : "Locuințe de vânzare"}
            {sector ? ` în ${sector}` : ", direct de la proprietari"}
          </h1>
          <p className="mb-5 mt-1.5 text-ink-600">
            {results.length} {results.length === 1 ? "anunț verificat" : "anunțuri verificate"} · fără comision
          </p>
          {results.length === 0 ? (
            <div className="rounded-[20px] border-[1.5px] border-dashed border-ink-300 p-10 text-center">
              <h2 className="mb-2 text-xl font-bold">
                {hasFilters ? "Niciun anunț pentru filtrele alese" : "Primele anunțuri verificate apar în curând"}
              </h2>
              <p className="mb-4 text-ink-600">
                {hasFilters ? "Încearcă altă zonă sau un buget mai mare." : "Verificăm fiecare proprietar înainte să publice."}
              </p>
              {hasFilters && <Link href={mode === "inchiriere" ? "/anunturi?tip=inchiriere" : "/anunturi"} className={btnCls("primary")}>Șterge filtrele</Link>}
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-[18px]">
              {results.map((l) => <ListingCard key={l.id} l={l} />)}
            </div>
          )}

          <div className="mt-6 rounded-2xl bg-gold-50 px-5 py-4 text-gold-800">
            {user ? (
              <ActionForm action={createAlert} className="flex flex-wrap items-center justify-between gap-3">
                <span><b>Nu ai găsit încă?</b> Primești pe e-mail anunțurile noi pentru această căutare.</span>
                <input type="hidden" name="mode" value={mode} />
                <input type="hidden" name="zona" value={sector ?? ""} />
                <input type="hidden" name="camere" value={roomsNow} />
                <input type="hidden" name="pretMax" value={filters.maxPrice ?? ""} />
                <input type="hidden" name="q" value={q} />
                <Submit variant="accent">Anunță-mă pe e-mail</Submit>
              </ActionForm>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span><b>Nu ai găsit încă?</b> Fă-ți cont și primești pe e-mail anunțurile noi din zona ta.</span>
                <Link href={`/cont/autentificare?next=${encodeURIComponent(hrefWith({}))}`} className={btnCls("accent")}>
                  Anunță-mă pe e-mail
                </Link>
              </div>
            )}
          </div>
        </div>

        <aside aria-label="Hartă" className="sticky top-4 flex-[1_1_360px]">
          <div className="relative h-[620px] overflow-hidden rounded-[20px] bg-ink-100">
            <ListingsMap pins={pins} center={BUCHAREST_CENTER} />
          </div>
          <p className="mt-2 text-[13px] text-ink-600">
            Apasă pe un preț ca să deschizi anunțul. Pozițiile sunt aproximative (zona sectorului); adresa exactă o afli de la proprietar.
          </p>
        </aside>
      </div>
    </div>
  );
}
