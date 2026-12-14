import Link from "next/link";
import { searchListings, type ListingSort } from "@/lib/listings";
import { ListingCard } from "@/components/listing-card";
import { btnCls, inputCls } from "@/components/ui";
import { BUDGETS, SECTORS } from "@/lib/text";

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

export default async function Page({ searchParams }: PageProps<"/anunturi">) {
  const sp = await searchParams;
  const sector = typeof sp.zona === "string" && (SECTORS as readonly string[]).includes(sp.zona) ? sp.zona : undefined;
  const sort: ListingSort = sp.sort === "asc" || sp.sort === "desc" ? sp.sort : "noi";
  const q = str(sp.q);
  const filters = { sector, rooms: num(sp.camere), maxPrice: num(sp.pretMax), minPrice: num(sp.pretMin), q: q || undefined, sort };
  const results = await searchListings(filters);
  const hasFilters = Boolean(sector || filters.rooms || filters.maxPrice || filters.minPrice || q);

  // Linkurile pentru butoanele de camere păstrează restul filtrelor.
  const roomHref = (v: string) => {
    const p = new URLSearchParams();
    for (const [k, val] of Object.entries(sp)) if (typeof val === "string" && val && k !== "camere") p.set(k, val);
    if (v) p.set("camere", v);
    const s = p.toString();
    return s ? `/anunturi?${s}` : "/anunturi";
  };
  const roomsNow = filters.rooms ? String(Math.min(filters.rooms, 4)) : "";

  return (
    <div>
      <section className="bleed -mt-8 border-b border-ink-200 bg-white py-4">
        <form className="flex flex-wrap items-end gap-2.5">
          <label className={`${fld} min-w-[200px] flex-[1_1_200px]`}>
            Zonă sau cuvânt cheie
            <input name="q" defaultValue={q} placeholder="ex. Floreasca, metrou, balcon" className={inputCls} />
          </label>
          <label className={`${fld} flex-[0_1_170px]`}>
            Sector
            <select name="zona" defaultValue={sector ?? ""} className={inputCls}>
              <option value="">Toate</option>
              {SECTORS.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className={`${fld} flex-[0_1_190px]`}>
            Buget
            <select name="pretMax" defaultValue={filters.maxPrice ? String(filters.maxPrice) : ""} className={inputCls}>
              {BUDGETS.map((b) => <option key={b.v} value={b.v}>{b.t}</option>)}
              {filters.maxPrice && !BUDGETS.some((b) => b.v === String(filters.maxPrice)) && (
                <option value={filters.maxPrice}>Până la {filters.maxPrice.toLocaleString("ro-RO")} €</option>
              )}
            </select>
          </label>
          <label className={`${fld} flex-[0_1_180px]`}>
            Sortează
            <select name="sort" defaultValue={sort} className={inputCls}>
              <option value="noi">Cele mai noi</option>
              <option value="asc">Preț crescător</option>
              <option value="desc">Preț descrescător</option>
            </select>
          </label>
          {roomsNow && <input type="hidden" name="camere" value={roomsNow} />}
          {filters.minPrice && <input type="hidden" name="pretMin" value={filters.minPrice} />}
          <button className={btnCls("primary", "flex-[0_1_130px]")}>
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
              href={roomHref(r.v)}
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

      <div className="pt-6">
        <h1 className="text-[26px] font-extrabold">
          {sector ? `Locuințe de vânzare în ${sector}` : "Locuințe de vânzare, direct de la proprietari"}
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
            {hasFilters && <Link href="/anunturi" className={btnCls("primary")}>Șterge filtrele</Link>}
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-[18px]">
            {results.map((l) => <ListingCard key={l.id} l={l} />)}
          </div>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gold-50 px-5 py-4 text-gold-800">
          <span><b>Ai o locuință de vânzare?</b> Publici gratuit, după ce îți verificăm proprietatea.</span>
          <Link href="/cont/inregistrare?rol=owner" className={btnCls("accent")}>Adaugă anunț gratuit</Link>
        </div>
      </div>
    </div>
  );
}
