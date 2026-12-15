"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { btnCls } from "./ui";
import { useL } from "./locale-provider";

export type FormState = { error?: string; ok?: string } | undefined;
type Action = (state: FormState, data: FormData) => Promise<FormState>;

export function ActionForm({
  action,
  children,
  className,
  encType,
  resetOnOk,
  id,
}: {
  id?: string;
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
      id={id}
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
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="whitespace-pre-line break-words rounded-xl font-bold border border-gold-200 bg-gold-50 px-3 py-2 text-sm text-navy-700">
          {state.ok}
        </p>
      )}
      {children}
    </form>
  );
}

export function Submit({ children, variant = "primary" }: { children: React.ReactNode; variant?: "primary" | "accent" | "danger" | "ghost" }) {
  const { pending } = useFormStatus();
  const L = useL();

  return (
    <button
      type="submit"
      disabled={pending}
      className={btnCls(variant)}
    >
      {pending ? L("Se trimite…", "Sending…") : children}
    </button>
  );
}
