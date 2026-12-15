"use client";

import { Badge, CheckIcon } from "./ui";
import { useL } from "./locale-provider";

export function VerifiedBadge({ label, solid = false }: { label?: string; solid?: boolean }) {
  const L = useL();
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-bold ${
        solid ? "bg-white text-gold-700 shadow-[0_2px_8px_rgba(14,26,51,.12)]" : "bg-gold-100 text-gold-700"
      }`}
    >
      <CheckIcon className="h-3.5 w-3.5" />
      {label ?? L("Proprietar verificat", "Verified owner")}
    </span>
  );
}

/** Anunț publicat de echipă cu acordul proprietarului, care încă nu și-a confirmat identitatea și extrasul CF. */
export function TeamBadge({ solid = false }: { solid?: boolean }) {
  const L = useL();
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-bold ${
        solid ? "bg-white text-ink-700 shadow-[0_2px_8px_rgba(14,26,51,.12)]" : "bg-ink-100 text-ink-700"
      }`}
    >
      {L("Adăugat de echipă, în curs de verificare", "Added by our team, being verified")}
    </span>
  );
}

type Tone = "green" | "amber" | "red" | "stone";
const STATUS: Record<string, { ro: string; en: string; tone: Tone }> = {
  pending: { ro: "În verificare", en: "Being checked", tone: "amber" },
  approved: { ro: "Verificat", en: "Verified", tone: "green" },
  declined: { ro: "Respins", en: "Declined", tone: "red" },
  submitted: { ro: "Trimis", en: "Submitted", tone: "amber" },
  manual_review: { ro: "În revizuire", en: "Under review", tone: "amber" },
  rejected: { ro: "Respins", en: "Rejected", tone: "red" },
  draft: { ro: "Ciornă", en: "Draft", tone: "stone" },
  published: { ro: "Publicat", en: "Published", tone: "green" },
  pending_review: { ro: "Așteaptă aprobarea", en: "Awaiting approval", tone: "amber" },
  paused: { ro: "Pus pe pauză", en: "Paused", tone: "stone" },
  removed: { ro: "Șters", en: "Removed", tone: "red" },
};

export function StatusBadge({ status }: { status: string }) {
  const L = useL();
  const s = STATUS[status];
  return <Badge tone={s?.tone ?? "stone"}>{s ? L(s.ro, s.en) : status}</Badge>;
}
