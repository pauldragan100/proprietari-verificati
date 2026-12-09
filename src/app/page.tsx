import Link from "next/link";
import { searchListings } from "@/lib/listings";
import { ListingCard } from "@/components/listing-card";
import { SITE_TAGLINE } from "@/lib/site";

export default async function Home() {
  const latest = await searchListings({}, 6);
  return (
    <div className="space-y-14">
      <section className="grid gap-8 md:grid-cols-2 md:items-center">
        <div className="space-y-5">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">
            Cumperi direct de la proprietar. Verificat.
          </h1>
          <p className="text-lg text-stone-600">{SITE_TAGLINE}</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/anunturi" className="rounded-md bg-emerald-700 px-5 py-2.5 font-medium text-white hover:bg-emerald-800">
              Vezi anunțurile
            </Link>
            <Link href="/cont/inregistrare?rol=owner" className="rounded-md border border-stone-300 bg-white px-5 py-2.5 font-medium hover:bg-stone-50">
              Publică gratuit ca proprietar
            </Link>
          </div>
        </div>
        <ol className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 text-sm">
          {[
            ["Identitate confirmată", "Fiecare vânzător își confirmă identitatea înainte să publice."],
            ["Proprietate dovedită", "Verificăm extrasul de carte funciară: numele vânzătorului trebuie să apară ca proprietar."],
            ["Fără agenți, fără comision", "Agenții nu pot publica. Cine cere comision e scos de pe platformă."],
            ["Telefonul tău rămâne privat", "Primul contact se face prin mesageria platformei."],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-800">
                {i + 1}
              </span>
              <div>
                <p className="font-medium">{t}</p>
                <p className="text-stone-600">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-xl font-semibold">Cele mai noi anunțuri în București și Ilfov</h2>
          <Link href="/anunturi" className="text-sm text-emerald-800 underline">Toate</Link>
        </div>
        {latest.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-stone-600">
            Primele anunțuri verificate apar în curând.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {latest.map((l) => <ListingCard key={l.id} l={l} />)}
          </div>
        )}
      </section>
    </div>
  );
}
