"use client";

import { useEffect, useRef } from "react";
import { useL } from "./locale-provider";

/** Pe telefon filtrele stau pliate sub un buton „Filtre” (PV-35); pe ecrane mari sunt mereu deschise. */
export function MobileFilters({ active, children }: { active: number; children: React.ReactNode }) {
  const L = useL();
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const sync = () => {
      if (ref.current) ref.current.open = mq.matches || active > 0;
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [active]);
  return (
    <details ref={ref} open className="w-full md:w-auto md:flex-[999_1_auto]">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-xl border-[1.5px] border-ink-300 px-4 text-sm font-bold md:hidden">
        {L("Filtre", "Filters")}
        {active > 0 && ` (${active})`}
      </summary>
      <div className="mt-2.5 flex flex-wrap items-end gap-2.5 md:mt-0">{children}</div>
    </details>
  );
}
