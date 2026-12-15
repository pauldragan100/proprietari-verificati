import Link from "next/link";
import { searchListings } from "@/lib/listings";
import { ListingCard } from "@/components/listing-card";
import { btnCls, CheckIcon, ShieldIcon } from "@/components/ui";
import { HeroSearch } from "@/components/hero-search";
import { getCurrentUser } from "@/lib/auth";
import { cityName, POPULAR } from "@/lib/ro-geo";
import { getLocale } from "@/lib/locale";
import { makeL } from "@/lib/i18n";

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

export default async function Home({ searchParams }: PageProps<"/">) {
  const { cont } = await searchParams;
  const user = await getCurrentUser();
  const latest = await searchListings({ userId: user?.id }, 8);
  const locale = await getLocale();
  const L = makeL(locale);
  return (
    <div>
      {cont === "sters" && (
        <p role="status" className="mb-4 rounded-xl border border-gold-200 bg-gold-50 px-4 py-3 text-sm font-bold text-navy-700">
          {L(
            "Contul tău a fost închis. Datele se șterg definitiv în 14 zile; până atunci, ne poți scrie din pagina Contact dacă te răzgândești.",
            "Your account has been closed. Your data is permanently deleted in 14 days; until then, write to us via the Contact page if you change your mind.",
          )}
        </p>
      )}
      <section className="bleed -mt-8 overflow-hidden bg-ink-50 pb-16 pt-14">
        <div className="flex flex-wrap items-center gap-12">
          <div className="min-w-0 flex-[1_1_520px]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gold-100 px-3 py-1.5 text-[13px] font-bold text-gold-700">
              <CheckIcon className="h-3.5 w-3.5" />
              {L("Doar proprietari verificați · în toată România", "Verified owners only · all over Romania")}
            </span>
            <h1 className="mb-3.5 mt-[18px] text-[40px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[54px]">
              {L("Casa potrivită, direct de la proprietar.", "The right home, straight from the owner.")}
            </h1>
            <p className="mb-7 max-w-[540px] text-[19px] leading-normal text-ink-600">
              {L(
                "Fiecare vânzător își dovedește proprietatea cu extras de carte funciară. Fără agenți, fără comision, fără surprize.",
                "Every seller proves ownership with a land register extract. No agents, no commission, no surprises.",
              )}
            </p>
            <HeroSearch />
            <div className="mt-[18px] flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-ink-600">{L("Caută în:", "Search in:")}</span>
              {POPULAR.map(({ county, city }) => (
                <Link
                  key={city}
                  href={`/anunturi?judet=${encodeURIComponent(county)}`}
                  className="inline-flex min-h-[42px] items-center rounded-full border-[1.5px] border-ink-300 bg-white px-4 text-sm font-semibold text-ink-900 no-underline hover:border-navy-700"
                >
                  {cityName(city, locale)}
                </Link>
              ))}
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-[460px] flex-[1_1_380px]">
            {latest[0] ? (
              <div className="-rotate-2">
                <ListingCard l={latest[0]} />
              </div>
            ) : (
              <div className="-rotate-2 overflow-hidden rounded-[18px] border border-ink-200 bg-white shadow-[0_20px_50px_rgba(14,26,51,.16)]">
                {/* Fotografie Unsplash (licență liberă), decorativă, cât timp nu există anunțuri. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/img/hero.jpg" alt="" className="aspect-[4/3.6] w-full object-cover" />
              </div>
            )}
            <div className="absolute -left-2 top-[36%] flex items-center gap-2.5 rounded-[14px] bg-white px-3.5 py-3 text-sm font-bold shadow-[0_12px_30px_rgba(14,26,51,.16)] sm:-left-[18px]">
              <span className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-gold-100 text-navy-700">
                <ShieldIcon className="h-[18px] w-[18px]" />
              </span>
              {L("Extras CF verificat", "Land register checked")}
            </div>
            <div className="absolute -right-2 bottom-[70px] rounded-[14px] bg-navy-900 px-4 py-3 text-sm font-bold text-white shadow-[0_12px_30px_rgba(14,26,51,.25)] sm:-right-[14px]">
              {L("0 € comision", "€0 commission")}
            </div>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4 pt-7">
        {[
          [L("Proprietate dovedită", "Proven ownership"), L("Extras CF verificat și identitate confirmată prin apel video", "Land register extract checked and ID confirmed by video call"), <ShieldIcon key="i" />],
          [
            L("Zero comision", "Zero commission"),
            L("Gratuit pentru ambele părți", "Free for both sides"),
            <svg key="i" aria-hidden width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <circle cx="12" cy="12" r="9" />
              <path d="M6 18L18 6" />
            </svg>,
          ],
          [
            L("Vorbești direct", "Talk directly"),
            L("Mesajele care cer bani sunt verificate de echipă", "Messages asking for money are checked by our team"),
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
            <h2 className="text-[30px] font-extrabold tracking-[-0.01em]">{L("Anunțuri noi, verificate", "New verified listings")}</h2>
            <p className="mt-1.5 text-ink-600">{L("Fiecare primește insigna aurie după ce am confirmat proprietarul.", "Each one gets the gold badge once we have confirmed the owner.")}</p>
          </div>
          <Link href="/anunturi" className={btnCls("ghost")}>{L("Vezi toate anunțurile", "See all listings")}</Link>
        </div>
        {latest.length === 0 ? (
          <p className="rounded-[20px] border-[1.5px] border-dashed border-ink-300 p-10 text-center text-ink-600">
            {L("Primele anunțuri verificate apar în curând.", "The first verified listings are coming soon.")}
          </p>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5">
            {latest.map((l) => <ListingCard key={l.id} l={l} />)}
          </div>
        )}
      </section>

      <section id="cum" className="scroll-mt-6 pt-[72px]">
        <h2 className="mb-6 text-[30px] font-extrabold tracking-[-0.01em]">{L("Cum funcționează", "How it works")}</h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-5">
          <div className="rounded-[20px] bg-ink-50 p-7">
            <h3 className="mb-[18px] text-xl font-bold">{L("Pentru cumpărători și chiriași", "For buyers and tenants")}</h3>
            <div className="flex flex-col gap-4">
              <StepItem n={1} title={L("Cauți pe hartă sau după filtre", "Search on the map or with filters")} text={L("Cumpărare sau chirie, județ, buget, camere.", "Buy or rent, county, budget, rooms.")} />
              <StepItem n={2} title={L("Vezi ce am verificat", "See what we checked")} text={L("Fiecare anunț arată verificările făcute.", "Every listing shows the checks we made.")} />
              <StepItem n={3} title={L("Scrii direct proprietarului", "Message the owner directly")} text={L("Și propui o oră pentru vizionare.", "And suggest a time for a viewing.")} />
            </div>
          </div>
          <div className="rounded-[20px] bg-navy-900 p-7 text-white">
            <h3 className="mb-[18px] text-xl font-bold">{L("Pentru proprietari", "For owners")}</h3>
            <div className="flex flex-col gap-4">
              <StepItem dark n={1} title={L("Îți confirmi identitatea", "Confirm your identity")} text={L("Printr-un apel video scurt, cu actul în mână.", "Through a short video call, with your ID in hand.")} />
              <StepItem dark n={2} title={L("Încarci extrasul CF", "Upload the land register extract")} text={L("Din MyEterra, gratuit. Îl verificăm noi, rapid.", "Free from MyEterra. We check it quickly.")} />
              <StepItem dark n={3} title={L("Publici anunțul gratuit", "Publish your listing for free")} text={L("Un coleg îl verifică înainte să apară, de obicei în 24 de ore.", "A colleague checks it before it goes live, usually within 24 hours.")} />
            </div>
            <Link href="/cont/inregistrare?rol=owner" className={btnCls("accent", "mt-[22px]")}>{L("Publică anunțul gratuit", "Publish your listing for free")}</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
