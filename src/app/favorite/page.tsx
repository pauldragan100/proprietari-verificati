import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { searchListings } from "@/lib/listings";
import { ListingCard } from "@/components/listing-card";
import { btnCls } from "@/components/ui";

export const metadata = { title: "Favorite" };

export default async function Page() {
  const user = await requireUser();
  const favs = await searchListings({ favoritesOf: user.id }, 100);
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">Favorite</h1>
          <p className="mt-1.5 text-ink-600">Anunțurile salvate cu inimioara. Dispar de aici când proprietarul le retrage.</p>
        </div>
        <Link href="/alerte" className={btnCls("ghost")}>Alertele mele pe e-mail</Link>
      </div>
      {favs.length === 0 ? (
        <div className="rounded-[20px] border-[1.5px] border-dashed border-ink-300 p-10 text-center">
          <h2 className="mb-2 text-xl font-bold">Niciun anunț salvat încă</h2>
          <p className="mb-4 text-ink-600">Apasă inimioara de pe un anunț ca să-l găsești ușor mai târziu.</p>
          <Link href="/anunturi" className={btnCls("primary")}>Caută locuințe</Link>
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-[18px]">
          {favs.map((l) => <ListingCard key={l.id} l={l} />)}
        </div>
      )}
    </div>
  );
}
