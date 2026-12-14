"use client";

import { useState } from "react";
import { useLocale } from "./locale-provider";

const SLOTS = [
  { ro: "Mâine, 18:00", en: "Tomorrow, 18:00" },
  { ro: "Sâmbătă, 11:00", en: "Saturday, 11:00" },
  { ro: "Duminică, 16:00", en: "Sunday, 16:00" },
];
const LINE = { ro: "Aș putea veni la vizionare: ", en: "I could come for a viewing: " };

/** Butoane cu ore de vizionare: ora aleasă se adaugă în mesajul către proprietar. */
export function VisitSlots() {
  const [picked, setPicked] = useState<string | null>(null);
  const locale = useLocale();

  function pick(e: React.MouseEvent<HTMLButtonElement>, slot: string) {
    const ta = e.currentTarget.form?.elements.namedItem("body") as HTMLTextAreaElement | null;
    if (ta) {
      const base = ta.value.replace(/\n*(Aș putea veni la vizionare|I could come for a viewing): [^\n]*$/, "");
      ta.value = slot === picked ? base : `${base}\n\n${LINE[locale]}${locale === "ro" ? slot.toLowerCase() : slot}.`;
    }
    setPicked(slot === picked ? null : slot);
  }

  return (
    <div className="flex flex-col gap-1.5 text-[13px] font-bold text-ink-600">
      {locale === "en" ? "Suggest a viewing time" : "Propune o oră pentru vizionare"}
      <div className="flex flex-wrap gap-1.5">
        {SLOTS.map((x) => x[locale]).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={picked === s}
            onClick={(e) => pick(e, s)}
            className={`min-h-[42px] cursor-pointer rounded-full border-[1.5px] px-3 text-[13px] font-semibold ${
              picked === s ? "border-ink-900 bg-ink-900 text-white" : "border-ink-300 bg-white text-ink-900 hover:border-navy-700"
            }`}
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
