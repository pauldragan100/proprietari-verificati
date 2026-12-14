"use client";

import { useState } from "react";
import { ActionForm, Submit } from "./form";
import { inputCls } from "./ui";
import { useL } from "./locale-provider";
import { bookSlot, joinOpenHouse } from "@/app/actions/viewings";

export type BookerDay = { day: string; label: string; slots: { start: number; label: string }[] };
export type BookerOpenHouse = { id: string; label: string; placesLeft: number | null; mine: boolean; note: string | null };

const chip = (on: boolean) =>
  `min-h-[42px] cursor-pointer rounded-full border-[1.5px] px-3 text-[13px] font-semibold ${
    on ? "border-ink-900 bg-ink-900 text-white" : "border-ink-300 bg-white text-ink-900 hover:border-navy-700"
  }`;

/** Rezervarea unei vizionări direct din anunț: zi → oră → confirmare. Plus open house-urile anunțului. */
export function ViewingBooker({
  listingId,
  days,
  openHouses,
  replaceId,
  autoConfirm,
}: {
  listingId: string;
  days: BookerDay[];
  openHouses: BookerOpenHouse[];
  replaceId?: string;
  autoConfirm: boolean;
}) {
  const L = useL();
  const [day, setDay] = useState(days[0]?.day ?? "");
  const [start, setStart] = useState<number | null>(null);
  const current = days.find((d) => d.day === day);

  return (
    <div className="flex flex-col gap-4">
      {openHouses.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-[13px] font-bold text-ink-600">{L("Open house", "Open house")}</p>
          {openHouses.map((o) => (
            <div key={o.id} className="rounded-xl border border-gold-200 bg-gold-50 p-3 text-sm">
              <b>{o.label}</b>
              <div className="text-ink-600">
                {o.placesLeft == null
                  ? L("Fără limită de locuri", "No limit on places")
                  : o.placesLeft > 0
                    ? L(`${o.placesLeft} locuri libere`, `${o.placesLeft} places left`)
                    : L("Complet", "Full")}
              </div>
              {o.note && <div className="mt-1 text-ink-700">{o.note}</div>}
              {o.mine ? (
                <p className="mt-2 font-bold text-navy-700">✓ {L("Ești înscris", "You are signed up")}</p>
              ) : o.placesLeft === 0 ? null : (
                <ActionForm action={joinOpenHouse} className="mt-2">
                  <input type="hidden" name="openHouseId" value={o.id} />
                  <Submit variant="accent">{L("Mă înscriu", "Sign me up")}</Submit>
                </ActionForm>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-2">
        <p className="text-[13px] font-bold text-ink-600">
          {replaceId ? L("Alege noua oră", "Pick the new time") : L("Alege ziua și ora vizionării", "Pick a day and time")}
        </p>
        {days.length === 0 ? (
          <p className="text-sm text-ink-600">{L("Nu mai sunt ore libere în următoarele 3 săptămâni. Scrie-i proprietarului.", "No free times in the next 3 weeks. Message the owner.")}</p>
        ) : (
          <>
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist">
              {days.map((d) => (
                <button
                  key={d.day}
                  type="button"
                  role="tab"
                  aria-selected={d.day === day}
                  onClick={() => {
                    setDay(d.day);
                    setStart(null);
                  }}
                  className={`${chip(d.day === day)} shrink-0`}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {current?.slots.map((s) => (
                <button key={s.start} type="button" aria-pressed={start === s.start} onClick={() => setStart(s.start)} className={chip(start === s.start)}>
                  {s.label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {start != null && (
        <ActionForm action={bookSlot} className="flex flex-col gap-3">
          <input type="hidden" name="listingId" value={listingId} />
          <input type="hidden" name="start" value={start} />
          {replaceId && <input type="hidden" name="replaceId" value={replaceId} />}
          {!replaceId && (
            <label className="flex flex-col gap-1.5 text-[13px] font-bold text-ink-600">
              {L("Mesaj pentru proprietar (opțional)", "Note for the owner (optional)")}
              <textarea name="note" rows={2} maxLength={500} className={inputCls} />
            </label>
          )}
          <Submit>
            {replaceId
              ? L("Mută vizionarea", "Move the viewing")
              : autoConfirm
                ? L("Programează vizionarea", "Book the viewing")
                : L("Cere vizionarea", "Request the viewing")}
          </Submit>
          <p className="text-xs text-ink-600">
            {autoConfirm
              ? L("Confirmarea e imediată. Primești adresa exactă și o reamintire cu o zi înainte.", "Confirmed instantly. You get the exact address and a reminder the day before.")
              : L("Proprietarul confirmă cererea. Primești adresa exactă după confirmare.", "The owner confirms the request. You get the exact address once confirmed.")}
          </p>
        </ActionForm>
      )}
    </div>
  );
}
