"use client";

import { useL } from "@/components/locale-provider";
import { btnCls } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const L = useL();
  return (
    <div className="mx-auto max-w-md space-y-4 py-16 text-center">
      <h1 className="text-[28px] font-extrabold">{L("Ceva n-a mers", "Something went wrong")}</h1>
      <p className="text-ink-600">{L("Am înregistrat eroarea. Încearcă din nou peste câteva secunde.", "We have logged the error. Please try again in a few seconds.")}</p>
      <button onClick={reset} className={btnCls("primary")}>{L("Încearcă din nou", "Try again")}</button>
    </div>
  );
}
