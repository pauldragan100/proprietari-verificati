"use client";

import { useState, useTransition } from "react";
import { suggestDescription } from "@/app/actions/ai";
import { inputCls } from "./ui";

/** Notițe libere -> AI-ul propune descrierea, care rămâne editabilă. */
export function DescriptionAssistant({ propertyId, enabled }: { propertyId: string; enabled: boolean }) {
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!enabled) return null;

  function run(e: React.MouseEvent<HTMLButtonElement>) {
    const form = e.currentTarget.form!;
    const get = (n: string) => (form.elements.namedItem(n) as HTMLInputElement | null)?.value ?? "";
    setError(null);
    start(async () => {
      const r = await suggestDescription({
        propertyId,
        rooms: get("rooms"),
        areaM2: get("areaM2"),
        floor: get("floor"),
        yearBuilt: get("yearBuilt"),
        notes,
      });
      if (r.error) return setError(r.error);
      const ta = form.elements.namedItem("description") as HTMLTextAreaElement;
      ta.value = r.text!;
      ta.focus();
    });
  }

  return (
    <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
      <p className="text-sm font-medium text-emerald-900">Asistent AI pentru descriere</p>
      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={3}
        className={inputCls}
        placeholder="Notițe libere: renovat în 2023, centrală nouă, 5 minute de metrou, vecini liniștiți, parcare în spate…"
      />
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button
        type="button"
        onClick={run}
        disabled={pending}
        className="rounded-md bg-emerald-700 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
      >
        {pending ? "Scriu…" : "Scrie-mi descrierea"}
      </button>
      <p className="text-xs text-emerald-900/70">Completează întâi camerele și suprafața. Textul apare mai jos și îl poți modifica.</p>
    </div>
  );
}
