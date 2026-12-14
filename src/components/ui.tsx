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
    <label className="block space-y-1.5">
      <span className="text-[13px] font-bold text-ink-600">{label}</span>
      {children}
      {hint && <span className="block text-xs text-ink-500">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "w-full min-h-12 rounded-xl border-[1.5px] border-ink-300 bg-white px-3.5 py-2.5 text-[15px] text-ink-900 placeholder:text-ink-400 focus:border-navy-700 focus:outline-none focus:ring-[3px] focus:ring-gold-200";

export function Badge({ tone, children }: { tone: "green" | "amber" | "red" | "stone"; children: React.ReactNode }) {
  const cls = {
    green: "bg-gold-50 text-navy-700 ring-gold-200",
    amber: "bg-amber-50 text-amber-800 ring-amber-200",
    red: "bg-red-50 text-red-800 ring-red-200",
    stone: "bg-ink-100 text-ink-700 ring-ink-200",
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${cls}`}>{children}</span>;
}

export function VerifiedBadge({ label = "Proprietar verificat", solid = false }: { label?: string; solid?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-bold ${
        solid ? "bg-white text-gold-700 shadow-[0_2px_8px_rgba(14,26,51,.12)]" : "bg-gold-100 text-gold-700"
      }`}
    >
      <CheckIcon className="h-3.5 w-3.5" />
      {label}
    </span>
  );
}

export function CheckIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.2} className={className}>
      <path d="M5 12l5 5L20 7" />
    </svg>
  );
}

export function ShieldIcon({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={className}>
      <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
      <path d="M8.5 12l2.5 2.5 4.5-5" />
    </svg>
  );
}

/** Clase pentru butoane și linkuri-buton, ca în simulare. */
export const btn = {
  base: "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-[15px] font-bold no-underline transition-colors disabled:opacity-50",
  primary: "bg-navy-700 text-white hover:bg-navy-800 hover:text-white",
  accent: "bg-gold-400 text-gold-900 hover:bg-gold-500",
  ghost: "border-[1.5px] border-ink-300 bg-white text-ink-900 hover:border-navy-700",
  danger: "bg-red-700 text-white hover:bg-red-800",
};
export const btnCls = (v: "primary" | "accent" | "ghost" | "danger" = "primary", extra = "") =>
  `${btn.base} ${btn[v]} ${extra}`;

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-ink-200 bg-white p-6 shadow-[0_6px_18px_rgba(14,26,51,.04)] ${className ?? ""}`}>{children}</div>;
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
