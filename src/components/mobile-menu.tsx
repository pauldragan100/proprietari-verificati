"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Meniul de pe telefon (<details>). Layout-ul nu se re-montează la navigare,
 * așa că îl închidem explicit: la schimbarea paginii, la clic pe un link sau
 * buton din meniu, la atingere în afara lui și la Escape.
 */
export function MobileMenu({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();
  const search = useSearchParams();

  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname, search]);

  useEffect(() => {
    const close = () => {
      if (ref.current?.open) ref.current.open = false;
    };
    const onPointer = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && ref.current?.open) {
        close();
        ref.current?.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const onClick = (e: React.MouseEvent) => {
    const el = (e.target as HTMLElement).closest("a, button");
    if (el && el.tagName !== "SUMMARY" && !el.closest("summary")) {
      // Lăsăm navigarea / trimiterea formularului să pornească, apoi închidem.
      setTimeout(() => {
        if (ref.current) ref.current.open = false;
      }, 0);
    }
  };

  return (
    <details ref={ref} className={className} onClick={onClick}>
      {children}
    </details>
  );
}
