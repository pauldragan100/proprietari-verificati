"use client";

import { useState } from "react";
import { useL } from "./locale-provider";

/** Galeria din pagina anunțului: poza mare, săgeți și miniaturi. */
export function Gallery({ photos, badge }: { photos: string[]; badge?: React.ReactNode }) {
  const [i, setI] = useState(0);
  const L = useL();
  const n = photos.length;
  const go = (d: number) => setI((v) => (v + d + n) % n);
  const arrow =
    "absolute top-1/2 -mt-6 flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border-0 bg-white shadow-[0_4px_12px_rgba(0,0,0,.15)]";
  return (
    <div>
      <div className="relative aspect-[16/10] overflow-hidden rounded-[20px] bg-ink-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photos[i]} alt={L(`Fotografia ${i + 1} din ${n}`, `Photo ${i + 1} of ${n}`)} className="absolute inset-0 h-full w-full object-cover" />
        {n > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label={L("Fotografia anterioară", "Previous photo")} className={`${arrow} left-3.5`}>
              <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0E1A33" strokeWidth={2.6}>
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
            <button type="button" onClick={() => go(1)} aria-label={L("Fotografia următoare", "Next photo")} className={`${arrow} right-3.5`}>
              <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0E1A33" strokeWidth={2.6}>
                <path d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </>
        )}
        {badge && <span className="absolute left-4 top-4">{badge}</span>}
        <span className="absolute bottom-4 right-4 rounded-full bg-navy-900/75 px-3 py-1.5 text-[13px] font-bold text-white">
          {i + 1} / {n}
        </span>
      </div>
      {n > 1 && (
        <div className="mt-3 flex flex-wrap gap-2.5">
          {photos.map((src, k) => (
            <button
              key={src}
              type="button"
              onClick={() => setI(k)}
              aria-label={L(`Arată fotografia ${k + 1}`, `Show photo ${k + 1}`)}
              aria-current={k === i ? "true" : undefined}
              className={`h-[68px] w-24 cursor-pointer overflow-hidden rounded-xl border-[3px] p-0 ${
                k === i ? "border-navy-700" : "border-transparent"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
