"use client";

import { useState, useTransition } from "react";
import { suggestDescription } from "@/app/actions/ai";
import { btnCls, inputCls } from "./ui";
import { useL } from "./locale-provider";

/** Notițe libere -> AI-ul propune descrierea, care rămâne editabilă. */
export function DescriptionAssistant({ propertyId, enabled }: { propertyId: string; enabled: boolean }) {
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const L = useL();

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
    <div className="space-y-2 rounded-2xl border border-gold-200 bg-gold-50 p-4">
      <p className="text-sm font-bold text-gold-800">✦ {L("Scrie descrierea cu AI", "Write the description with AI")}</p>
      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={3}
        className={inputCls}
        placeholder={L("Notițe libere: renovat în 2023, centrală nouă, 5 minute de metrou, vecini liniștiți, parcare în spate…", "Free notes: renovated in 2023, new boiler, 5 minutes from the metro, quiet neighbours, parking at the back…")}
      />
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button
        type="button"
        onClick={run}
        disabled={pending}
        className={btnCls("ghost", "min-h-[42px] text-sm")}
      >
        {pending ? L("Scriu…", "Writing…") : L("Scrie-mi descrierea", "Write my description")}
      </button>
      <p className="text-xs text-gold-800/80">{L("Completează întâi camerele și suprafața. Textul apare mai jos și îl poți modifica.", "Fill in rooms and floor area first. The text appears below and you can edit it. The AI writes in Romanian.")}</p>
    </div>
  );
}
