"use client";

import { useState } from "react";
import { btnCls, inputCls } from "./ui";
import { budgetOptions } from "@/lib/text";
import { makeL } from "@/lib/i18n";
import { useLocale } from "./locale-provider";

const fld = "flex flex-col gap-1.5 text-[13px] font-bold text-ink-600";

/** Căutarea din pagina principală, cu tab-urile Cumpăr / Închiriez. */
export function HeroSearch() {
  const [rent, setRent] = useState(false);
  const locale = useLocale();
  const L = makeL(locale);
  const tab = (on: boolean) =>
    `inline-flex min-h-[42px] cursor-pointer items-center rounded-[10px] border-0 px-[18px] text-[15px] font-bold ${
      on ? "bg-gold-100 text-gold-700" : "bg-transparent text-ink-600 hover:text-ink-900"
    }`;
  return (
    <form action="/anunturi" className="max-w-[620px] rounded-[20px] bg-white p-3.5 shadow-[0_20px_50px_rgba(14,26,51,.12)]">
      <div className="mb-2.5 flex gap-1" role="group" aria-label={L("Ce cauți", "What are you looking for")}>
        <button type="button" aria-pressed={!rent} onClick={() => setRent(false)} className={tab(!rent)}>{L("Cumpăr", "Buy")}</button>
        <button type="button" aria-pressed={rent} onClick={() => setRent(true)} className={tab(rent)}>{L("Închiriez", "Rent")}</button>
      </div>
      {rent && <input type="hidden" name="tip" value="inchiriere" />}
      <div className="flex flex-wrap gap-2.5">
        <label className={`${fld} flex-[2_1_220px]`}>
          {L("Unde cauți?", "Where?")}
          <input name="q" placeholder={L("Oraș, cartier sau sector, ex. Cluj-Napoca", "Town, neighbourhood or sector, e.g. Cluj-Napoca")} className={inputCls} />
        </label>
        <label className={`${fld} flex-[1_1_150px]`}>
          {rent ? L("Chirie", "Rent") : L("Buget", "Budget")}
          <select key={String(rent)} name="pretMax" defaultValue="" className={inputCls}>
            {budgetOptions(rent ? "inchiriere" : "vanzare", locale).map((b) => <option key={b.v} value={b.v}>{b.t}</option>)}
          </select>
        </label>
        <button className={btnCls("primary", "min-h-[50px] flex-[1_1_120px] self-end")}>
          <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6}>
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-4-4" />
          </svg>
          {L("Caută", "Search")}
        </button>
      </div>
    </form>
  );
}
