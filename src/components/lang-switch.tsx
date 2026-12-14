"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { setLocale } from "@/app/actions/locale";
import { useLocale } from "./locale-provider";

/** Selectorul RO / EN din antet. */
export function LangSwitch() {
  const locale = useLocale();
  const path = usePathname();
  const qs = useSearchParams().toString();
  const back = qs ? `${path}?${qs}` : path;
  return (
    <form action={setLocale} className="flex rounded-[10px] border-[1.5px] border-ink-300 p-0.5" aria-label="Limba / Language">
      <input type="hidden" name="back" value={back} />
      {(["ro", "en"] as const).map((l) => (
        <button
          key={l}
          name="lang"
          value={l}
          aria-pressed={locale === l}
          lang={l}
          title={l === "ro" ? "Română" : "English"}
          className={`min-h-9 min-w-10 cursor-pointer rounded-lg px-2 text-[13px] font-extrabold ${
            locale === l ? "bg-navy-700 text-white" : "text-ink-600 hover:text-ink-900"
          }`}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </form>
  );
}
