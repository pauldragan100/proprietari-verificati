const STEPS = ["Identitatea ta", "Locuința și extrasul CF", "Verificarea noastră", "Anunțul: preț, descriere, poze"];

/**
 * Cei 4 pași până la anunț, ca în simulare.
 * `current` e pasul la care e proprietarul (1–4); `done` marchează pașii încheiați.
 */
export function OwnerSteps({ current, done = [] }: { current: number; done?: number[] }) {
  return (
    <ol className="mb-6 flex flex-wrap gap-x-[18px] gap-y-3" aria-label="Pașii până la anunț">
      {STEPS.map((t, i) => {
        const n = i + 1;
        const isDone = done.includes(n);
        const isCur = n === current && !isDone;
        return (
          <li
            key={t}
            aria-current={isCur ? "step" : undefined}
            className={`flex items-center gap-2.5 text-sm font-bold ${isCur || isDone ? "text-ink-900" : "text-ink-500"}`}
          >
            <i
              className={`flex h-8 w-8 items-center justify-center rounded-full not-italic ${
                isDone ? "bg-gold-100 text-gold-700" : isCur ? "bg-navy-700 text-white" : "bg-ink-100"
              }`}
            >
              {isDone ? "✓" : n}
            </i>
            {t}
          </li>
        );
      })}
    </ol>
  );
}

/** Fundalul gri și cardul alb al paginilor de publicare. */
export function PublishShell({
  title,
  intro,
  steps,
  children,
  aside,
}: {
  title: string;
  intro?: React.ReactNode;
  steps: React.ReactNode;
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <section className="bleed -mb-16 -mt-8 bg-ink-50 pb-[72px] pt-10">
      <h1 className="mb-1.5 text-[34px] font-extrabold tracking-[-0.01em]">{title}</h1>
      {intro && <div className="mb-6 max-w-3xl text-[17px] text-ink-600">{intro}</div>}
      {steps}
      <div className="flex flex-wrap items-start gap-6">
        <div className="box-border min-w-0 flex-[999_1_560px] rounded-[20px] bg-white p-7 shadow-[0_10px_30px_rgba(14,26,51,.06)]">
          {children}
        </div>
        {aside && <aside className="max-w-[380px] flex-[1_1_300px]">{aside}</aside>}
      </div>
    </section>
  );
}
