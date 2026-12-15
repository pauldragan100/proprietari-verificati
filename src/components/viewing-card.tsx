import Link from "next/link";
import type { Locale, Translate } from "@/lib/i18n";
import type { ViewingRow } from "@/lib/viewings";
import { canSeeAddress } from "@/lib/viewings";
import { fmtDayShort, fmtTime } from "@/lib/time";
import { placeText } from "@/lib/ro-geo";
import { ActionForm, Submit } from "./form";
import { Badge, btnCls, inputCls } from "./ui";
import { cancelViewing, decideViewing } from "@/app/actions/viewings";
import { googleMapsUrl } from "@/lib/geo-route";

export function ViewingStatus({ status, L }: { status: ViewingRow["status"]; L: Translate }) {
  const s = {
    pending: { t: L("Așteaptă confirmarea", "Awaiting confirmation"), tone: "amber" as const },
    confirmed: { t: L("Confirmată", "Confirmed"), tone: "green" as const },
    declined: { t: L("Refuzată", "Declined"), tone: "red" as const },
    cancelled: { t: L("Anulată", "Cancelled"), tone: "stone" as const },
  }[status];
  return <Badge tone={s.tone}>{s.t}</Badge>;
}

export function fullAddress(v: Pick<ViewingRow, "address" | "sector" | "locality" | "county">) {
  return [v.address, v.sector, v.locality && v.locality !== v.county ? v.locality : null, v.county].filter(Boolean).join(", ");
}

/** O vizionare în listă, din perspectiva vizitatorului sau a proprietarului. */
export function ViewingCard({
  v,
  as,
  L,
  locale,
  travelNote,
  past,
}: {
  v: ViewingRow;
  as: "visitor" | "owner";
  L: Translate;
  locale: Locale;
  travelNote?: string;
  past?: boolean;
}) {
  const showAddress = canSeeAddress(v) || as === "owner";
  const isOh = v.kind === "open_house";
  return (
    <div className={`rounded-2xl border bg-white p-4 ${v.status === "pending" && as === "owner" && !past ? "border-gold-400" : "border-ink-200"}`}>
      {travelNote && <p className="mb-2 text-xs font-semibold text-ink-500">↓ {travelNote}</p>}
      <div className="flex flex-wrap items-start gap-3">
        <div className="w-[68px] shrink-0 rounded-xl bg-navy-700 py-2 text-center text-white">
          <div className="text-lg font-extrabold leading-none">{fmtTime(v.startsAt, locale)}</div>
          <div className="mt-1 text-[11px] opacity-80">{past ? fmtDayShort(v.startsAt, locale) : fmtTime(v.endsAt, locale)}</div>
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/anunturi/${v.listingId}`} className="font-bold hover:underline">{v.listingTitle}</Link>
            {isOh && <Badge tone="green">Open house</Badge>}
            <ViewingStatus status={v.status} L={L} />
          </div>
          <p className="text-sm text-ink-600">
            {as === "visitor" ? L("Proprietar", "Owner") : L("Vizitator", "Visitor")}: {v.otherName}
            {" · "}
            {showAddress ? <b className="text-ink-900">{fullAddress(v)}</b> : placeText(v, locale)}
          </p>
          {!showAddress && v.status === "pending" && (
            <p className="text-xs text-ink-500">{L("Adresa exactă apare după confirmare.", "The exact address appears once confirmed.")}</p>
          )}
          {!showAddress && isOh && v.status === "confirmed" && (
            <p className="text-xs text-ink-500">{L("Adresa exactă și indicațiile apar cu o zi înainte.", "The exact address and directions appear one day before.")}</p>
          )}
          {showAddress && v.openHouseNote && <p className="text-sm text-ink-700">{L("Indicații", "Directions")}: {v.openHouseNote}</p>}
          {v.note && <p className="text-sm text-ink-700">„{v.note}”</p>}
          {v.cancelReason && v.status !== "confirmed" && v.status !== "pending" && (
            <p className="text-sm text-ink-600">{L("Motiv", "Reason")}: {v.cancelReason}</p>
          )}
        </div>
      </div>

      {!past && (v.status === "confirmed" || v.status === "pending") && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-ink-100 pt-3">
          {as === "owner" && v.status === "pending" && (
            <>
              <ActionForm action={decideViewing} className="flex">
                <input type="hidden" name="id" value={v.id} />
                <input type="hidden" name="decision" value="accept" />
                <Submit>{L("Acceptă", "Accept")}</Submit>
              </ActionForm>
              <details className="text-sm">
                <summary className={btnCls("ghost", "min-h-12 cursor-pointer list-none")}>{L("Refuză", "Decline")}</summary>
                <ActionForm action={decideViewing} className="mt-2 flex flex-col gap-2">
                  <input type="hidden" name="id" value={v.id} />
                  <input type="hidden" name="decision" value="decline" />
                  <input name="reason" maxLength={300} className={inputCls} placeholder={L("Motiv (opțional), ex. propun altă oră", "Reason (optional), e.g. suggest another time")} />
                  <Submit variant="danger">{L("Refuză cererea", "Decline the request")}</Submit>
                </ActionForm>
              </details>
            </>
          )}
          {v.status === "confirmed" && v.lat != null && v.lng != null && v.geocodeStatus === "ok" && as === "visitor" && (
            <a href={googleMapsUrl([{ lat: v.lat, lng: v.lng }], "masina")} target="_blank" rel="noreferrer" className={btnCls("ghost", "min-h-10 text-sm")}>
              {L("Navighează", "Directions")}
            </a>
          )}
          {v.status === "confirmed" && (
            <a href={`/api/vizionari/${v.id}/ics`} className={btnCls("ghost", "min-h-10 text-sm")}>
              {L("Adaugă în calendar", "Add to calendar")}
            </a>
          )}
          {as === "visitor" && !isOh && (
            <Link href={`/anunturi/${v.listingId}?muta=${v.id}#vizionare`} className={btnCls("ghost", "min-h-10 text-sm")}>
              {L("Mută", "Reschedule")}
            </Link>
          )}
          {v.conversationId && (
            <Link href={`/mesaje/${v.conversationId}`} className={btnCls("ghost", "min-h-10 text-sm")}>
              {L("Mesaje", "Messages")}
            </Link>
          )}
          <details className="text-sm">
            <summary className="cursor-pointer px-2 py-2 font-semibold text-red-800">{L("Anulează", "Cancel")}</summary>
            <ActionForm action={cancelViewing} className="mt-2 flex flex-col gap-2">
              <input type="hidden" name="id" value={v.id} />
              <input name="reason" maxLength={300} className={inputCls} placeholder={L("Motiv (opțional)", "Reason (optional)")} />
              <Submit variant="danger">{L("Anulează vizionarea", "Cancel the viewing")}</Submit>
            </ActionForm>
          </details>
        </div>
      )}
    </div>
  );
}
