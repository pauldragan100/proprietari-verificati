"use client";

import { useEffect, useState } from "react";
import { inputCls } from "./ui";
import { VerifiedBadge } from "./badges";
import { formatPrice, type ListingMode } from "@/lib/text";
import { useL, useLocale } from "./locale-provider";
import { makeL } from "@/lib/i18n";

const fld = "block space-y-1.5";
const lbl = "text-[13px] font-bold text-ink-600";

/** Vând / Închiriez și prețul, cu eticheta potrivită. */
export function ModeAndPrice() {
  const [mode, setMode] = useState<ListingMode>("vanzare");
  const L = useL();
  const tab = (on: boolean) =>
    `inline-flex min-h-[42px] cursor-pointer items-center rounded-[10px] px-[18px] text-[15px] font-bold ${
      on ? "bg-gold-100 text-gold-700" : "text-ink-600"
    }`;
  return (
    <>
      <fieldset className="w-max rounded-xl bg-ink-50 p-1">
        <legend className="sr-only">{L("Ce vrei să faci", "What do you want to do")}</legend>
        {(["vanzare", "inchiriere"] as const).map((m) => (
          <label key={m} className={tab(mode === m)}>
            <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="sr-only" />
            {m === "vanzare" ? L("Vând", "Sell") : L("Închiriez", "Let")}
          </label>
        ))}
      </fieldset>
      <label className={fld}>
        <span className={lbl}>{mode === "inchiriere" ? L("Chirie lunară (EUR)", "Monthly rent (EUR)") : L("Preț (EUR)", "Price (EUR)")}</span>
        <input
          name="priceEur"
          type="number"
          inputMode="numeric"
          min={mode === "inchiriere" ? 50 : 5000}
          required
          className={inputCls}
          placeholder={mode === "inchiriere" ? L("ex. 450", "e.g. 450") : L("ex. 120000", "e.g. 120000")}
        />
      </label>
    </>
  );
}

type Preview = { title: string; mode: ListingMode; price: number; rooms: string; area: string; floor: string; photo: string | null };

/** Cardul din rezultate, actualizat pe măsură ce proprietarul completează formularul. */
export function LivePreview({ formId, place }: { formId: string; place: string }) {
  const locale = useLocale();
  const L = makeL(locale);
  const [p, setP] = useState<Preview>({ title: "", mode: "vanzare", price: 0, rooms: "", area: "", floor: "", photo: null });

  useEffect(() => {
    const form = document.getElementById(formId) as HTMLFormElement | null;
    if (!form) return;
    let url: string | null = null;
    const read = () => {
      const d = new FormData(form);
      const file = (form.elements.namedItem("photos") as HTMLInputElement | null)?.files?.[0];
      if (url) URL.revokeObjectURL(url);
      url = file ? URL.createObjectURL(file) : null;
      setP({
        title: String(d.get("title") ?? ""),
        mode: d.get("mode") === "inchiriere" ? "inchiriere" : "vanzare",
        price: Number(d.get("priceEur")) || 0,
        rooms: String(d.get("rooms") ?? ""),
        area: String(d.get("areaM2") ?? ""),
        floor: String(d.get("floor") ?? ""),
        photo: url,
      });
    };
    form.addEventListener("input", read);
    form.addEventListener("change", read);
    return () => {
      form.removeEventListener("input", read);
      form.removeEventListener("change", read);
      if (url) URL.revokeObjectURL(url);
    };
  }, [formId]);

  const rooms = Number(p.rooms);
  const specs = [
    rooms ? (rooms === 1 ? L("garsonieră", "studio") : L(`${rooms} camere`, `${rooms} rooms`)) : L("camere", "rooms"),
    p.area ? `${p.area} m²` : "m²",
    p.floor ? `${L("etaj", "floor")} ${p.floor}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div>
      <div className="mb-2.5 text-[13px] font-bold text-ink-600">{L("Previzualizare anunț", "Listing preview")}</div>
      <div className="overflow-hidden rounded-[18px] border border-ink-200 bg-white shadow-[0_6px_18px_rgba(14,26,51,.06)]">
        <div className="relative aspect-[4/3] overflow-hidden bg-ink-100">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.photo ?? "/img/placeholder.jpg"} alt="" className={`absolute inset-0 h-full w-full object-cover ${p.photo ? "" : "opacity-40"}`} />
          <span className="absolute left-3 top-3"><VerifiedBadge solid /></span>
        </div>
        <div className="flex flex-col gap-1 px-4 pb-4 pt-3.5">
          <span className="text-[21px] font-extrabold">{p.price ? formatPrice(p.price, p.mode, locale) : L("Preț", "Price")}</span>
          <span className="text-[15px] font-semibold leading-snug">{p.title || L("Titlul anunțului", "Listing title")}</span>
          <span className="text-sm text-ink-600">{specs}</span>
          <span className="text-[13px] text-ink-600">{place}</span>
        </div>
      </div>
      <p className="mt-3 text-[13px] text-ink-600">{L("Așa îți vor vedea cumpărătorii anunțul în rezultate.", "This is how buyers will see your listing in the results.")}</p>
    </div>
  );
}
