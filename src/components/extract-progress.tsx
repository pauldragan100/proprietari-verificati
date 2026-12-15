"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { btnCls } from "./ui";

const STEPS = ["Verificăm dacă site-ul permite citirea…", "Citim pagina anunțului…", "Descărcăm și curățăm pozele…", "Completăm câmpurile…"];

/** Butonul de extragere, cu pașii afișați cât timp serverul lucrează (poate dura până la ~30 s). */
export function ExtractButton({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(() => setI((x) => Math.min(x + 1, STEPS.length - 1)), 4000);
    return () => {
      clearInterval(t);
      setI(0);
    };
  }, [pending]);
  return (
    <div className="space-y-2">
      <button type="submit" disabled={pending} className={btnCls("primary")}>
        {pending ? "Se extrage…" : children}
      </button>
      {pending && (
        <div role="status" className="space-y-1.5">
          <div className="h-2 overflow-hidden rounded-full bg-ink-100">
            <div className="h-full rounded-full bg-navy-700 transition-all duration-700" style={{ width: `${((i + 1) / STEPS.length) * 90}%` }} />
          </div>
          <p className="text-sm text-ink-600">{STEPS[i]}</p>
        </div>
      )}
    </div>
  );
}
