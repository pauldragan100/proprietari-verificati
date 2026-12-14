"use client";

import { useState } from "react";

const SLOTS = ["Mâine, 18:00", "Sâmbătă, 11:00", "Duminică, 16:00"];

/** Butoane cu ore de vizionare: ora aleasă se adaugă în mesajul către proprietar. */
export function VisitSlots() {
  const [picked, setPicked] = useState<string | null>(null);

  function pick(e: React.MouseEvent<HTMLButtonElement>, slot: string) {
    const ta = e.currentTarget.form?.elements.namedItem("body") as HTMLTextAreaElement | null;
    if (ta) {
      const base = ta.value.replace(/\n*Aș putea veni la vizionare: [^\n]*$/, "");
      ta.value = slot === picked ? base : `${base}\n\nAș putea veni la vizionare: ${slot.toLowerCase()}.`;
    }
    setPicked(slot === picked ? null : slot);
  }

  return (
    <div className="flex flex-col gap-1.5 text-[13px] font-bold text-ink-600">
      Propune o oră pentru vizionare
      <div className="flex flex-wrap gap-1.5">
        {SLOTS.map((s) => (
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
