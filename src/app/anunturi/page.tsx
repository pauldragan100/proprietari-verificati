import { searchListings } from "@/lib/listings";
import { ListingCard } from "@/components/listing-card";
import { inputCls } from "@/components/ui";
import { SECTORS } from "@/lib/text";

export const metadata = { title: "Anunțuri" };

const num = (v: unknown) => (typeof v === "string" && /^\d+$/.test(v) ? Number(v) : undefined);

export default async function Page({ searchParams }: PageProps<"/anunturi">) {
  const sp = await searchParams;
  const sector = typeof sp.zona === "string" && (SECTORS as readonly string[]).includes(sp.zona) ? sp.zona : undefined;
  const filters = { sector, rooms: num(sp.camere), maxPrice: num(sp.pretMax), minPrice: num(sp.pretMin) };
  const results = await searchListings(filters);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Apartamente și case de vânzare, direct de la proprietari</h1>
      <form className="grid gap-3 rounded-xl border border-stone-200 bg-white p-4 sm:grid-cols-5">
        <select name="zona" defaultValue={sector ?? ""} className={inputCls} aria-label="Zona">
          <option value="">Toate zonele</option>
          {SECTORS.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select name="camere" defaultValue={String(filters.rooms ?? "")} className={inputCls} aria-label="Camere">
          <option value="">Orice nr. de camere</option>
          <option value="1">1 cameră</option>
          <option value="2">2 camere</option>
          <option value="3">3 camere</option>
          <option value="4">4+ camere</option>
        </select>
        <input name="pretMin" type="number" placeholder="Preț minim €" defaultValue={filters.minPrice} className={inputCls} />
        <input name="pretMax" type="number" placeholder="Preț maxim €" defaultValue={filters.maxPrice} className={inputCls} />
        <button className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800">Caută</button>
      </form>
      <p className="text-sm text-stone-600">{results.length} {results.length === 1 ? "anunț" : "anunțuri"}</p>
      {results.length === 0 ? (
        <p className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-stone-600">
          Niciun anunț nu corespunde filtrelor.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((l) => <ListingCard key={l.id} l={l} />)}
        </div>
      )}
    </div>
  );
}
