"use client";

import { createContext, useContext } from "react";
import { makeL, type Locale } from "@/lib/i18n";

const Ctx = createContext<Locale>("ro");

export function LocaleProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <Ctx.Provider value={locale}>{children}</Ctx.Provider>;
}

export function useLocale(): Locale {
  return useContext(Ctx);
}

/** În componentele client: const L = useL(); L("Caută", "Search"). */
export function useL() {
  return makeL(useContext(Ctx));
}
