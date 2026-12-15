import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getLocale, titleMeta } from "@/lib/locale";
import { makeL } from "@/lib/i18n";
import { ActionForm, Submit } from "@/components/form";
import { btnCls, Card, Field, inputCls } from "@/components/ui";
import { ViewingCard } from "@/components/viewing-card";
import { cancelOpenHouse, createOpenHouse, saveViewingSettings } from "@/app/actions/viewings";
import { freeSlots, openHousesFor, ownerViewings, SUGGESTED_HOURS, viewingConfig } from "@/lib/viewings";
import { addDays, fmtDay, fmtDayShort, fmtTime, hm, todayLocal, weekdayName } from "@/lib/time";

const timeCls = inputCls.replace("w-full", "w-[116px]").replace("min-h-12", "min-h-10");

export function generateMetadata() {
  return titleMeta("Program de vizionări", "Viewing schedule");
}

export default async function Page({ params }: PageProps<"/proprietar/anunt/[id]/vizionari">) {
  const user = await requireUser(["owner", "admin"]);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [l] = await sql<{ id: string; title: string; status: string }[]>`
    select id, title, status from listings where id = ${id} and owner_id = ${user.id} and status <> 'removed'`;
  if (!l) notFound();
  const locale = await getLocale();
  const L = makeL(locale);
  const [cfg, openHouses, upcoming, preview] = await Promise.all([
    viewingConfig(id),
    openHousesFor(id, null),
    ownerViewings(user.id),
    freeSlots(id, null, { days: 7 }),
  ]);
  const mine = upcoming.filter((v) => v.listingId === id);
  const hours = cfg.configured ? cfg.hours : SUGGESTED_HOURS;
  const s = cfg.settings;
  const registrations = await sql<{ openHouseId: string; name: string }[]>`
    select v.open_house_id, split_part(u.full_name, ' ', 1) as name from viewings v join users u on u.id = v.visitor_id
    where v.listing_id = ${id} and v.kind = 'open_house' and v.status in ('pending','confirmed') order by v.created_at`;
  const today = todayLocal();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href="/proprietar" className="text-sm font-semibold text-ink-600 no-underline hover:text-navy-700">← {L("Contul meu", "My account")}</Link>
        <h1 className="mt-2 text-[28px] font-extrabold tracking-[-0.01em]">{L("Program de vizionări", "Viewing schedule")}</h1>
        <p className="text-ink-600">{l.title}</p>
      </div>

      {!cfg.configured && (
        <p className="rounded-xl bg-gold-50 px-4 py-3 text-sm text-gold-900">
          {L(
            "Ți-am propus un program obișnuit (seara în timpul săptămânii și sâmbăta dimineața). Modifică-l cum îți convine și salvează: de atunci cumpărătorii își aleg singuri ora, fără telefoane.",
            "We suggested a typical schedule (weekday evenings and Saturday morning). Adjust it and save: from then on buyers pick a time themselves, no phone calls.",
          )}
        </p>
      )}

      <Card>
        <h2 className="mb-1 text-lg font-bold">{L("Când poți primi vizitatori", "When you can receive visitors")}</h2>
        <p className="mb-4 text-sm text-ink-600">{L("Ore în fiecare săptămână. Poți adăuga un al doilea interval pe zi.", "Weekly hours. You can add a second window per day.")}</p>
        <ActionForm action={saveViewingSettings} className="space-y-5">
          <input type="hidden" name="listingId" value={l.id} />
          <div className="space-y-2">
            {[1, 2, 3, 4, 5, 6, 7].map((w) => {
              const rules = hours.filter((h) => h.weekday === w);
              const [a, b] = rules;
              return (
                <div key={w} className="flex flex-wrap items-center gap-2 rounded-xl border border-ink-200 px-3 py-2">
                  <label className="flex w-32 items-center gap-2 font-semibold capitalize">
                    <input type="checkbox" name={`on_${w}`} defaultChecked={rules.length > 0} className="h-5 w-5" />
                    {weekdayName(w, locale)}
                  </label>
                  <input type="time" step={900} name={`from_${w}`} defaultValue={a ? hm(a.startMin) : "17:30"} aria-label={L("de la", "from")} className={`${timeCls}`} />
                  <span>–</span>
                  <input type="time" step={900} name={`to_${w}`} defaultValue={a ? hm(a.endMin) : "20:00"} aria-label={L("până la", "to")} className={`${timeCls}`} />
                  <span className="ml-2 text-xs text-ink-500">{L("și", "and")}</span>
                  <input type="time" step={900} name={`from2_${w}`} defaultValue={b ? hm(b.startMin) : ""} aria-label={L("al doilea interval, de la", "second window, from")} className={`${timeCls}`} />
                  <span>–</span>
                  <input type="time" step={900} name={`to2_${w}`} defaultValue={b ? hm(b.endMin) : ""} aria-label={L("al doilea interval, până la", "second window, to")} className={`${timeCls}`} />
                </div>
              );
            })}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={L("Durata unei vizionări", "Viewing length")}>
              <select name="slotMinutes" defaultValue={s.slotMinutes} className={inputCls}>
                {[15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} min</option>)}
              </select>
            </Field>
            <Field label={L("Pauză între vizionări", "Break between viewings")}>
              <select name="bufferMinutes" defaultValue={s.bufferMinutes} className={inputCls}>
                {[0, 5, 10, 15, 30].map((m) => <option key={m} value={m}>{m === 0 ? L("fără", "none") : `${m} min`}</option>)}
              </select>
            </Field>
            <Field label={L("Preaviz minim", "Minimum notice")}>
              <select name="minNoticeHours" defaultValue={s.minNoticeHours} className={inputCls}>
                {[0, 1, 2, 3, 6, 12, 24, 48].map((h) => <option key={h} value={h}>{h === 0 ? L("fără", "none") : `${h} ${L(h === 1 ? "oră" : "ore", h === 1 ? "hour" : "hours")}`}</option>)}
              </select>
            </Field>
          </div>

          <div className="space-y-2">
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="autoConfirm" defaultChecked={s.autoConfirm} className="mt-0.5 h-5 w-5" />
              <span>
                <b>{L("Confirmare automată", "Confirm automatically")}</b>
                <br />
                <span className="text-ink-600">{L("Recomandăm să o lași debifată: așa accepți tu fiecare cerere, iar adresa exactă pleacă doar după ce accepți. Dacă o bifezi, oricine își face cont și rezervă primește imediat adresa.", "We recommend leaving it unticked: you accept each request and the exact address is only sent after that. If ticked, anyone who signs up and books gets the address straight away.")}</span>
              </span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="enabled" defaultChecked={s.enabled} className="h-5 w-5" />
              <b>{L("Primesc programări pentru acest anunț", "Accept bookings for this listing")}</b>
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-[13px] font-bold text-ink-600">{L("Zile în care nu poți", "Days you are not available")}</p>
            {cfg.blocked.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {cfg.blocked.map((d) => (
                  <label key={d} className="flex items-center gap-1.5 rounded-full bg-ink-100 px-3 py-1.5 text-sm">
                    {fmtDayShort(d, locale)}
                    <input type="checkbox" name="unblock" value={d} aria-label={L("deblochează", "unblock")} />
                    <span className="text-xs text-ink-500">{L("scoate", "remove")}</span>
                  </label>
                ))}
              </div>
            )}
            <input type="date" name="blockAdd" min={today} max={addDays(today, 120)} className={`${inputCls} sm:w-60`} />
          </div>
          <Submit>{L("Salvează programul", "Save the schedule")}</Submit>
        </ActionForm>
        {cfg.configured && (
          <p className="mt-4 text-sm text-ink-600">
            {preview.length
              ? L(`În următoarele 7 zile ai ${preview.length} intervale libere. Primul: ${fmtDayShort(preview[0].start, locale)}, ${fmtTime(preview[0].start, locale)}.`, `In the next 7 days you have ${preview.length} free times. First: ${fmtDayShort(preview[0].start, locale)}, ${fmtTime(preview[0].start, locale)}.`)
              : l.status === "published"
                ? L("Nu ai intervale libere în următoarele 7 zile.", "You have no free times in the next 7 days.")
                : L("Programările pornesc după ce publici anunțul.", "Bookings start once you publish the listing.")}
          </p>
        )}
      </Card>

      <Card>
        <h2 className="mb-1 text-lg font-bold">Open house</h2>
        <p className="mb-4 text-sm text-ink-600">
          {L("O zi și o oră la care pot veni mai mulți cumpărători deodată. Cei care au salvat anunțul primesc o notificare.", "A day and time when several buyers can come at once. People who saved the listing get a notification.")}
        </p>
        {openHouses.length > 0 && (
          <div className="mb-4 space-y-2">
            {openHouses.map((o) => {
              const regs = registrations.filter((r) => r.openHouseId === o.id);
              return (
                <div key={o.id} className="rounded-xl border border-gold-200 bg-gold-50 p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <b className="capitalize">{fmtDay(o.startsAt, locale)}, {fmtTime(o.startsAt, locale)}–{fmtTime(o.endsAt, locale)}</b>
                    <span>{o.taken}{o.capacity ? ` / ${o.capacity}` : ""} {L("înscriși", "signed up")}</span>
                  </div>
                  {regs.length > 0 && <p className="mt-1 text-ink-700">{regs.map((r) => r.name).join(", ")}</p>}
                  {o.note && <p className="mt-1 text-ink-600">{o.note}</p>}
                  <details className="mt-2">
                    <summary className="cursor-pointer font-semibold text-red-800">{L("Anulează open house-ul", "Cancel the open house")}</summary>
                    <ActionForm action={cancelOpenHouse} className="mt-2">
                      <input type="hidden" name="id" value={o.id} />
                      <Submit variant="danger">{L("Da, anulează și anunță vizitatorii", "Yes, cancel and tell the visitors")}</Submit>
                    </ActionForm>
                  </details>
                </div>
              );
            })}
          </div>
        )}
        <ActionForm action={createOpenHouse} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="listingId" value={l.id} />
          <Field label={L("Ziua", "Day")}>
            <input type="date" name="day" required min={today} max={addDays(today, 90)} className={inputCls} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label={L("De la", "From")}>
              <input type="time" step={900} name="from" required defaultValue="11:00" className={inputCls} />
            </Field>
            <Field label={L("Până la", "To")}>
              <input type="time" step={900} name="to" required defaultValue="13:00" className={inputCls} />
            </Field>
          </div>
          <Field label={L("Limită de vizitatori (opțional)", "Visitor limit (optional)")}>
            <input type="number" name="capacity" min={1} max={500} className={inputCls} placeholder={L("fără limită", "no limit")} />
          </Field>
          <Field label={L("Notă pentru cei înscriși (opțional)", "Note for people who sign up (optional)")} hint={L("O văd doar vizitatorii înscriși.", "Only signed-up visitors see it.")}>
            <input name="note" maxLength={500} className={inputCls} placeholder={L("ex. Interfon 12, etajul 3", "e.g. Intercom 12, 3rd floor")} />
          </Field>
          </div>
          <Submit variant="accent">{L("Creează open house", "Create open house")}</Submit>
        </ActionForm>
      </Card>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{L("Vizionări programate", "Booked viewings")}</h2>
          <Link href="/vizionari?rol=proprietar" className={btnCls("ghost", "min-h-10 text-sm")}>{L("Toate vizionările", "All viewings")}</Link>
        </div>
        {mine.length === 0 && <p className="text-sm text-ink-600">{L("Nicio vizionare programată încă.", "No viewings booked yet.")}</p>}
        {mine.map((v) => <ViewingCard key={v.id} v={v} as="owner" L={L} locale={locale} />)}
      </section>
    </div>
  );
}
