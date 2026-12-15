"use client";

import { useState } from "react";
import { inputCls } from "./ui";
import { useL, useLocale } from "./locale-provider";
import { BUCHAREST_SECTORS, BUCURESTI, cityName, COUNTIES } from "@/lib/ro-geo";

const fldFilter = "flex flex-col gap-1.5 text-[13px] font-bold text-ink-600";

/** Filtrele de loc din căutare: județ, apoi sector (doar pentru București). */
export function LocationFilter({ county, sector }: { county?: string; sector?: string }) {
  const L = useL();
  const locale = useLocale();
  const [c, setC] = useState(county ?? "");
  return (
    <>
      <label className={`${fldFilter} flex-[0_1_190px]`}>
        {L("Județ", "County")}
        <select name="judet" value={c} onChange={(e) => setC(e.target.value)} className={inputCls}>
          <option value="">{L("Toată țara", "All of Romania")}</option>
          {COUNTIES.map((x) => (
            <option key={x.name} value={x.name}>{cityName(x.name, locale)}</option>
          ))}
        </select>
      </label>
      {c === BUCURESTI && (
        <label className={`${fldFilter} flex-[0_1_140px]`}>
          {L("Sector", "Sector")}
          <select name="zona" defaultValue={sector ?? ""} className={inputCls}>
            <option value="">{L("Toate", "All")}</option>
            {BUCHAREST_SECTORS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
      )}
    </>
  );
}

/** Județ + localitate (sau sector în București) în formularul de locuință. */
export function LocationFormFields({ county, sector, locality }: { county?: string | null; sector?: string | null; locality?: string | null } = {}) {
  const L = useL();
  const locale = useLocale();
  const initial = county || BUCURESTI;
  const [c, setC] = useState(initial);
  const seat = COUNTIES.find((x) => x.name === c)?.seat;
  const lbl = "text-[13px] font-bold text-ink-600";
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block space-y-1.5">
        <span className={lbl}>{L("Județ", "County")}</span>
        <select name="county" value={c} onChange={(e) => setC(e.target.value)} className={inputCls}>
          {COUNTIES.map((x) => (
            <option key={x.name} value={x.name}>{cityName(x.name, locale)}</option>
          ))}
        </select>
      </label>
      {c === BUCURESTI ? (
        <label className="block space-y-1.5">
          <span className={lbl}>{L("Sector", "Sector")}</span>
          <select name="sector" className={inputCls} defaultValue={sector ?? ""}>
            <option value="" disabled>{L("Alege", "Choose")}</option>
            {BUCHAREST_SECTORS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
      ) : (
        <label className="block space-y-1.5">
          <span className={lbl}>{L("Localitate", "Town or village")}</span>
          <input
            key={c}
            name="locality"
            required
            defaultValue={c === initial && locality ? locality : seat}
            className={inputCls}
            placeholder={seat ? `${L("ex.", "e.g.")} ${seat}` : undefined}
          />
        </label>
      )}
    </div>
  );
}
