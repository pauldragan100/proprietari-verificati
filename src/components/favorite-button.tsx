"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toggleFavorite } from "@/app/actions/favorites";
import { useL } from "./locale-provider";

/** Inimioara de pe card și din pagina anunțului. Fără cont, duce la autentificare. */
export function FavoriteButton({
  listingId,
  initial,
  variant = "icon",
}: {
  listingId: string;
  initial: boolean;
  variant?: "icon" | "wide";
}) {
  const [fav, setFav] = useState(initial);
  const [pending, start] = useTransition();
  const router = useRouter();
  const path = usePathname();
  const L = useL();

  function click(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    start(async () => {
      const r = await toggleFavorite(listingId);
      if (r.login) router.push(`/cont/autentificare?next=${encodeURIComponent(path)}`);
      else if (r.fav !== undefined) {
        setFav(r.fav);
        router.refresh();
      }
    });
  }

  const heart = (
    <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill={fav ? "#E0AE3A" : "none"} stroke={fav ? "#A87A12" : "#0E1A33"} strokeWidth={2.2}>
      <path d="M12 20s-7-4.4-9.2-9A5 5 0 0 1 12 6a5 5 0 0 1 9.2 5C19 15.6 12 20 12 20z" />
    </svg>
  );

  if (variant === "wide")
    return (
      <button
        type="button"
        onClick={click}
        disabled={pending}
        aria-pressed={fav}
        className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-[1.5px] border-ink-300 bg-white px-5 text-[15px] font-bold text-ink-900 hover:border-navy-700 disabled:opacity-60"
      >
        {heart}
        {fav ? L("Salvat la favorite", "Saved to favourites") : L("Salvează la favorite", "Save to favourites")}
      </button>
    );

  return (
    <button
      type="button"
      onClick={click}
      disabled={pending}
      aria-pressed={fav}
      aria-label={fav ? L("Scoate de la favorite", "Remove from favourites") : L("Salvează la favorite", "Save to favourites")}
      className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-0 bg-white/95 shadow-[0_2px_8px_rgba(14,26,51,.12)] disabled:opacity-60"
    >
      {heart}
    </button>
  );
}
