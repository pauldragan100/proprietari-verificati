"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";

export type FormState = { error?: string; ok?: string } | undefined;
type Action = (state: FormState, data: FormData) => Promise<FormState>;

export function ActionForm({
  action,
  children,
  className,
  encType,
  resetOnOk,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  encType?: string;
  /** Golește formularul după un răspuns { ok } (ex. trimiterea unui mesaj). */
  resetOnOk?: boolean;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnOk && state?.ok !== undefined) ref.current?.reset();
  }, [state, resetOnOk]);
  return (
    <form
      ref={ref}
      action={formAction}
      // Trimitem manual ca React să nu golească formularul când serverul întoarce o eroare.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
      className={className ?? "space-y-4"}
      encType={encType}
    >
      {state?.error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {state.ok}
        </p>
      )}
      {children}
    </form>
  );
}

export function Submit({ children, variant = "primary" }: { children: React.ReactNode; variant?: "primary" | "danger" | "ghost" }) {
  const { pending } = useFormStatus();
  const styles = {
    primary: "bg-emerald-700 text-white hover:bg-emerald-800",
    danger: "bg-red-700 text-white hover:bg-red-800",
    ghost: "border border-stone-300 bg-white text-stone-800 hover:bg-stone-50",
  }[variant];
  return (
    <button
      type="submit"
      disabled={pending}
      className={`rounded-md px-4 py-2 text-sm font-medium disabled:opacity-60 ${styles}`}
    >
      {pending ? "Se trimite…" : children}
    </button>
  );
}
