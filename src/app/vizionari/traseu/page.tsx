import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getLocale, titleMeta } from "@/lib/locale";
import { makeL } from "@/lib/i18n";
import { ActionForm, Submit } from "@/components/form";
import { btnCls, Card, Field, inputCls } from "@/components/ui";
import { PLACEHOLDER_PHOTO } from "@/components/listing-card";
import { bookRoute, clearRoute, toggleRouteStop } from "@/app/actions/viewings";
import { proposeRoute, readRouteBasket, routeListings } from "@/lib/route";
import { addDays, fmtDayShort, fmtTime, hm, isDay, parseHm, todayLocal } from "@/lib/time";
import { placeText } from "@/lib/ro-geo";
import { MAX_ROUTE_STOPS } from "@/lib/viewings";

export function generateMetadata() {
  return titleMeta("Traseu de vizionări", "Viewing route");
}

export default async function Page({ searchParams }: PageProps<"/vizionari/traseu">) {
  const user = await requireUser();
  const sp = await searchParams;
  const locale = await getLocale();
  const L = makeL(locale);
  const basket = await readRouteBasket();
  const listings = await routeListings(basket, user.id);
  const today = todayLocal();
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const day = isDay(sp.zi) && days.includes(sp.zi) ? sp.zi : null;
  const fromMin = parseHm(sp.de) ?? 9 * 60;
  const toMin = parseHm(sp.pana) ?? 20 * 60;
  const mode = sp.mod === "pe_jos" ? "pe_jos" : "masina";
  const proposal = day && listings.length > 0 && toMin > fromMin
    ? await proposeRoute({ visitorId: user.id, listingIds: listings.map((l) => l.id), day, fromMin, toMin, mode })
    : null;
  const byId = new Map(listings.map((l) => [l.id, l]));
  const minutes = (ms: number) => Math.max(1, Math.round(ms / 60_000));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href="/vizionari" className="text-sm font-semibold text-ink-600 no-underline hover:text-navy-700">← {L("Vizionări", "Viewings")}</Link>
        <h1 className="mt-2 text-[28px] font-extrabold tracking-[-0.01em]">{L("Traseu de vizionări", "Viewing route")}</h1>
        <p className="text-ink-600">
          {L(
            "Vezi mai multe locuințe în aceeași zi. Alegem ordinea cu cel mai puțin drum și orele libere ale fiecărui proprietar, una după alta, cu timp de deplasare între ele.",
            "See several homes on the same day. We pick the order with the least travel and each owner's free times, one after another, with travel time in between.",
          )}
        </p>
      </div>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">{L(`Locuințe în traseu (${listings.length}/${MAX_ROUTE_STOPS})`, `Homes in your route (${listings.length}/${MAX_ROUTE_STOPS})`)}</h2>
          {listings.length > 0 && (
            <form action={clearRoute}>
              <button className="text-sm font-semibold text-red-800 underline">{L("Golește", "Clear")}</button>
            </form>
          )}
        </div>
        {listings.length === 0 ? (
          <p className="text-sm text-ink-600">
            {L("Nu ai adăugat nicio locuință. Din fiecare anunț apasă „Adaugă la traseul de vizionări”.", "You haven't added any homes. On each listing press “Add to my viewing route”.")}{" "}
            <Link href="/anunturi" className="font-bold underline">{L("Caută locuințe", "Find homes")}</Link>
          </p>
        ) : (
          <ul className="space-y-2">
            {listings.map((l) => (
              <li key={l.id} className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={l.coverId ? `/api/foto/${l.coverId}?m=1` : PLACEHOLDER_PHOTO} alt="" className="h-12 w-16 rounded-lg object-cover" />
                <div className="min-w-0 flex-1">
                  <Link href={`/anunturi/${l.id}`} className="block truncate font-semibold hover:underline">{l.title}</Link>
                  <span className="text-sm text-ink-600">{placeText(l, locale)}</span>
                </div>
                <form action={toggleRouteStop}>
                  <input type="hidden" name="listingId" value={l.id} />
                  <button className="text-sm font-semibold text-ink-600 underline">{L("Scoate", "Remove")}</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {listings.length > 0 && (
        <Card>
          <h2 className="mb-3 text-lg font-bold">{L("Când vrei să mergi", "When do you want to go")}</h2>
          <form method="get" className="grid gap-3 sm:grid-cols-4">
            <Field label={L("Ziua", "Day")}>
              <select name="zi" defaultValue={day ?? ""} required className={inputCls}>
                <option value="" disabled>{L("Alege", "Pick")}</option>
                {days.map((d) => <option key={d} value={d}>{fmtDayShort(d, locale)}</option>)}
              </select>
            </Field>
            <Field label={L("De la", "From")}>
              <input type="time" name="de" step={900} defaultValue={hm(fromMin)} className={inputCls} />
            </Field>
            <Field label={L("Până la", "Until")}>
              <input type="time" name="pana" step={900} defaultValue={hm(toMin)} className={inputCls} />
            </Field>
            <Field label={L("Cum te deplasezi", "How you travel")}>
              <select name="mod" defaultValue={mode} className={inputCls}>
                <option value="masina">{L("Cu mașina", "By car")}</option>
                <option value="pe_jos">{L("Pe jos", "On foot")}</option>
              </select>
            </Field>
            <div className="sm:col-span-4">
              <button className={btnCls("primary")}>{L("Propune traseul", "Suggest a route")}</button>
            </div>
          </form>
        </Card>
      )}

      {proposal && (
        <Card>
          <h2 className="mb-1 text-lg font-bold">{L("Traseul propus", "Suggested route")}</h2>
          {proposal.plan.stops.length === 0 ? (
            <p className="text-sm text-ink-600">{L("În ziua și intervalul alese nu se potrivește nicio vizionare. Încearcă altă zi sau un interval mai larg.", "No viewing fits that day and time window. Try another day or a wider window.")}</p>
          ) : (
            <>
              <p className="mb-4 text-sm text-ink-600">
                {L(
                  `${proposal.plan.stops.length} vizionări, ${fmtTime(proposal.plan.stops[0].start, locale)}–${fmtTime(proposal.plan.endsAt, locale)}, cam ${minutes(proposal.plan.travelMs)} min de drum în total.`,
                  `${proposal.plan.stops.length} viewings, ${fmtTime(proposal.plan.stops[0].start, locale)}–${fmtTime(proposal.plan.endsAt, locale)}, about ${minutes(proposal.plan.travelMs)} min of travel in total.`,
                )}{" "}
                {L("Adresele exacte le primești după confirmare.", "You get the exact addresses once confirmed.")}
              </p>
              <ol className="space-y-0">
                {proposal.plan.stops.map((s, i) => {
                  const l = byId.get(s.id)!;
                  return (
                    <li key={s.id}>
                      {i > 0 && (
                        <div className="ml-[33px] border-l-2 border-dashed border-ink-300 py-2 pl-5 text-xs font-semibold text-ink-500">
                          {s.travelMs < 60_000
                            ? L("aceeași zonă", "same area")
                            : `~${minutes(s.travelMs)} min ${mode === "pe_jos" ? L("pe jos", "on foot") : L("cu mașina", "by car")}`}
                        </div>
                      )}
                      <div className="flex items-center gap-3 rounded-xl border border-ink-200 p-3">
                        <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-navy-700 text-sm font-extrabold text-white">{i + 1}</span>
                        <div className="w-24 shrink-0 font-extrabold">{fmtTime(s.start, locale)}–{fmtTime(s.end, locale)}</div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold">{l.title}</div>
                          <div className="text-sm text-ink-600">
                            {placeText(l, locale)}
                            {s.openHouseId && <> · <b className="text-gold-700">Open house</b></>}
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
              {proposal.plan.skipped.length > 0 && (
                <div className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                  <b>{L("Nu încap în această zi:", "Don't fit on this day:")}</b>
                  <ul className="mt-1 list-disc pl-5">
                    {proposal.plan.skipped.map((id) => (
                      <li key={id}>
                        {byId.get(id)?.title} ·{" "}
                        {proposal.options[id] === -1
                          ? L("ai deja o vizionare programată aici", "you already have a viewing booked here")
                          : proposal.options[id] === 0
                          ? L("proprietarul nu are ore libere atunci", "the owner has no free times then")
                          : L("orele libere se suprapun cu celelalte", "the free times clash with the others")}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {(proposal.travelSource === "estimate" || proposal.approxIds.length > 0) && (
                <p className="mt-3 text-xs text-ink-500">
                  {L("Timpii de drum sunt estimați după distanță.", "Travel times are estimated from distance.")}
                </p>
              )}
              <ActionForm action={bookRoute} className="mt-4 space-y-2">
                <input type="hidden" name="day" value={day!} />
                <input type="hidden" name="mode" value={mode} />
                <input
                  type="hidden"
                  name="stops"
                  value={JSON.stringify(proposal.plan.stops.map((s) => ({ id: s.id, start: s.start, oh: s.openHouseId, t: Math.round(s.travelMs) })))}
                />
                <Submit>{L(`Programează toate cele ${proposal.plan.stops.length} vizionări`, `Book all ${proposal.plan.stops.length} viewings`)}</Submit>
                <p className="text-xs text-ink-600">{L("Ori se programează toate, ori niciuna. Proprietarii primesc notificare, tu primești reamintiri.", "Either all are booked or none. Owners get notified, you get reminders.")}</p>
              </ActionForm>
            </>
          )}
        </Card>
      )}
      {day && todayLocal() === day && <p className="text-xs text-ink-500">{L("Pentru azi luăm în calcul doar orele care n-au trecut.", "For today we only consider times that haven't passed.")}</p>}
    </div>
  );
}
