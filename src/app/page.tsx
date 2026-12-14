import Link from "next/link";
import { searchListings } from "@/lib/listings";
import { ListingCard } from "@/components/listing-card";
import { btnCls, CheckIcon, inputCls, ShieldIcon } from "@/components/ui";
import { BUDGETS, SECTORS } from "@/lib/text";

const fld = "flex flex-col gap-1.5 text-[13px] font-bold text-ink-600";

function StepItem({ n, title, text, dark }: { n: number; title: string; text: string; dark?: boolean }) {
  return (
    <div className="flex gap-3.5">
      <span
        className={`flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full font-extrabold ${
          dark ? "bg-gold-400 text-gold-900" : "bg-navy-700 text-white"
        }`}
      >
        {n}
      </span>
      <div>
        <b>{title}</b>
        <div className={`text-[15px] ${dark ? "text-[#B8C2D6]" : "text-ink-600"}`}>{text}</div>
      </div>
    </div>
  );
}

export default async function Home() {
  const latest = await searchListings({}, 8);
  return (
    <div>
      <section className="bleed -mt-8 overflow-hidden bg-ink-50 pb-16 pt-14">
        <div className="flex flex-wrap items-center gap-12">
          <div className="min-w-0 flex-[1_1_520px]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gold-100 px-3 py-1.5 text-[13px] font-bold text-gold-700">
              <CheckIcon className="h-3.5 w-3.5" />
              Doar proprietari verificați · București și Ilfov
            </span>
            <h1 className="mb-3.5 mt-[18px] text-[40px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[54px]">
              Casa potrivită, direct de la proprietar.
            </h1>
            <p className="mb-7 max-w-[540px] text-[19px] leading-normal text-ink-600">
              Fiecare vânzător își dovedește proprietatea cu extras de carte funciară. Fără agenți, fără comision, fără
              surprize.
            </p>
            <form action="/anunturi" className="max-w-[620px] rounded-[20px] bg-white p-3.5 shadow-[0_20px_50px_rgba(14,26,51,.12)]">
              <div className="flex flex-wrap gap-2.5">
                <label className={`${fld} flex-[2_1_220px]`}>
                  Unde cauți?
                  <input name="q" placeholder="Cartier sau sector, ex. Floreasca" className={inputCls} />
                </label>
                <label className={`${fld} flex-[1_1_150px]`}>
                  Buget
                  <select name="pretMax" defaultValue="" className={inputCls}>
                    {BUDGETS.map((b) => <option key={b.v} value={b.v}>{b.t}</option>)}
                  </select>
                </label>
                <button className={btnCls("primary", "min-h-[50px] flex-[1_1_120px] self-end")}>
                  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6}>
                    <circle cx="11" cy="11" r="7" />
                    <path d="M20 20l-4-4" />
                  </svg>
                  Caută
                </button>
              </div>
            </form>
            <div className="mt-[18px] flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-ink-600">Caută în:</span>
              {SECTORS.map((s) => (
                <Link
                  key={s}
                  href={`/anunturi?zona=${encodeURIComponent(s)}`}
                  className="inline-flex min-h-[42px] items-center rounded-full border-[1.5px] border-ink-300 bg-white px-4 text-sm font-semibold text-ink-900 no-underline hover:border-navy-700"
                >
                  {s}
                </Link>
              ))}
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-[460px] flex-[1_1_380px]">
            <div className="-rotate-2 overflow-hidden rounded-[18px] border border-ink-200 bg-white shadow-[0_20px_50px_rgba(14,26,51,.16)]">
              {/* Fotografie Unsplash (licență liberă), decorativă. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/img/hero.jpg" alt="" className="aspect-[4/3.6] w-full object-cover" />
            </div>
            <div className="absolute -left-2 top-[36%] flex items-center gap-2.5 rounded-[14px] bg-white px-3.5 py-3 text-sm font-bold shadow-[0_12px_30px_rgba(14,26,51,.16)] sm:-left-[18px]">
              <span className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-gold-100 text-navy-700">
                <ShieldIcon className="h-[18px] w-[18px]" />
              </span>
              Extras CF verificat
            </div>
            <div className="absolute -right-2 bottom-[70px] rounded-[14px] bg-navy-900 px-4 py-3 text-sm font-bold text-white shadow-[0_12px_30px_rgba(14,26,51,.25)] sm:-right-[14px]">
              0 € comision
            </div>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4 pt-7">
        {[
          ["Proprietate dovedită", "Extras CF și act de identitate", <ShieldIcon key="i" />],
          [
            "Zero comision",
            "Gratuit pentru ambele părți",
            <svg key="i" aria-hidden width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <circle cx="12" cy="12" r="9" />
              <path d="M6 18L18 6" />
            </svg>,
          ],
          [
            "Vorbești direct",
            "Mesaje filtrate, fără intermediari",
            <svg key="i" aria-hidden width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M4 5h16v11H8l-4 4z" />
              <path d="M8 10h8" />
            </svg>,
          ],
        ].map(([t, d, icon]) => (
          <div key={t as string} className="flex items-center gap-3.5 rounded-2xl border border-ink-200 p-[18px]">
            <span className="text-navy-700">{icon}</span>
            <div>
              <b>{t}</b>
              <div className="text-sm text-ink-600">{d}</div>
            </div>
          </div>
        ))}
      </section>

      <section className="pt-14">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[30px] font-extrabold tracking-[-0.01em]">Anunțuri noi, verificate</h2>
            <p className="mt-1.5 text-ink-600">Fiecare primește insigna aurie după ce am confirmat proprietarul.</p>
          </div>
          <Link href="/anunturi" className={btnCls("ghost")}>Vezi toate anunțurile</Link>
        </div>
        {latest.length === 0 ? (
          <p className="rounded-[20px] border-[1.5px] border-dashed border-ink-300 p-10 text-center text-ink-600">
            Primele anunțuri verificate apar în curând.
          </p>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5">
            {latest.map((l) => <ListingCard key={l.id} l={l} />)}
          </div>
        )}
      </section>

      <section id="cum" className="scroll-mt-6 pt-[72px]">
        <h2 className="mb-6 text-[30px] font-extrabold tracking-[-0.01em]">Cum funcționează</h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-5">
          <div className="rounded-[20px] bg-ink-50 p-7">
            <h3 className="mb-[18px] text-xl font-bold">Pentru cumpărători</h3>
            <div className="flex flex-col gap-4">
              <StepItem n={1} title="Cauți după filtre" text="Sector, buget, număr de camere." />
              <StepItem n={2} title="Vezi ce am verificat" text="Fiecare anunț arată verificările făcute." />
              <StepItem n={3} title="Scrii direct proprietarului" text="Telefonul tău rămâne privat." />
            </div>
          </div>
          <div className="rounded-[20px] bg-navy-900 p-7 text-white">
            <h3 className="mb-[18px] text-xl font-bold">Pentru proprietari</h3>
            <div className="flex flex-col gap-4">
              <StepItem dark n={1} title="Îți confirmi identitatea" text="Numele exact ca în buletin." />
              <StepItem dark n={2} title="Încarci extrasul CF" text="Din MyEterra, gratuit. Îl verificăm noi, rapid." />
              <StepItem dark n={3} title="AI-ul îți scrie descrierea" text="O modifici cum vrei și publici gratuit." />
            </div>
            <Link href="/cont/inregistrare?rol=owner" className={btnCls("accent", "mt-[22px]")}>Publică anunțul gratuit</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
