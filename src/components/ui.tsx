export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium text-stone-800">{label}</span>
      {children}
      {hint && <span className="block text-xs text-stone-500">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600";

export function Badge({ tone, children }: { tone: "green" | "amber" | "red" | "stone"; children: React.ReactNode }) {
  const cls = {
    green: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    amber: "bg-amber-50 text-amber-800 ring-amber-200",
    red: "bg-red-50 text-red-800 ring-red-200",
    stone: "bg-stone-100 text-stone-700 ring-stone-200",
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${cls}`}>{children}</span>;
}

export function VerifiedBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-0.5 text-xs font-semibold text-white">
      <svg aria-hidden viewBox="0 0 20 20" className="h-3.5 w-3.5 fill-current">
        <path d="M8.6 13.4 5.2 10l1.2-1.2 2.2 2.2 5-5L14.8 7z" />
      </svg>
      Proprietar verificat
    </span>
  );
}

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-stone-200 bg-white p-5 ${className ?? ""}`}>{children}</div>;
}

export const STATUS_LABEL: Record<string, { label: string; tone: "green" | "amber" | "red" | "stone" }> = {
  pending: { label: "În verificare", tone: "amber" },
  approved: { label: "Verificat", tone: "green" },
  declined: { label: "Respins", tone: "red" },
  submitted: { label: "Trimis", tone: "amber" },
  manual_review: { label: "În revizuire", tone: "amber" },
  rejected: { label: "Respins", tone: "red" },
  draft: { label: "Ciornă", tone: "stone" },
  published: { label: "Publicat", tone: "green" },
  paused: { label: "Pus pe pauză", tone: "stone" },
  removed: { label: "Șters", tone: "red" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS_LABEL[status] ?? { label: status, tone: "stone" as const };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}
