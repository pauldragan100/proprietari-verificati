import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getLocale, titleMeta } from "@/lib/locale";
import { makeL } from "@/lib/i18n";
import { btnCls } from "@/components/ui";
import { ViewingCard } from "@/components/viewing-card";
import { canSeeAddress, ownerViewings, runReminders, visitorViewings, type ViewingRow } from "@/lib/viewings";
import { readRouteBasket } from "@/lib/route";
import { fmtDay, localDay } from "@/lib/time";
import { googleMapsUrl } from "@/lib/geo-route";
import { after } from "next/server";

export function generateMetadata() {
  return titleMeta("Vizionări", "Viewings");
}

function byDay(rows: ViewingRow[]) {
  const m = new Map<string, ViewingRow[]>();
  for (const r of rows) {
    const d = localDay(r.startsAt);
    if (!m.has(d)) m.set(d, []);
    m.get(d)!.push(r);
  }
  return [...m.entries()];
}

export default async function Page({ searchParams }: PageProps<"/vizionari">) {
  const user = await requireUser();
  const { rol, ok } = await searchParams;
  const locale = await getLocale();
  const L = makeL(locale);
  const [[{ hasListings }], basket] = await Promise.all([
    sql<{ hasListings: boolean }[]>`select exists(select 1 from listings where owner_id = ${user.id} and status <> 'removed') as has_listings`,
    readRouteBasket(),
  ]);
  const asOwner = rol === "proprietar" && hasListings;
  const [upcoming, past] = await Promise.all(
    asOwner ? [ownerViewings(user.id), ownerViewings(user.id, true)] : [visitorViewings(user.id), visitorViewings(user.id, true)],
  );
  const routes = !asOwner
    ? await sql<{ id: string; travelMode: "masina" | "pe_jos"; plan: { id: string; start: number; t?: number }[] }[]>`
        select id, travel_mode, plan from viewing_routes where id = any(${[...new Set(upcoming.map((v) => v.routeId).filter(Boolean))] as string[]}::uuid[])`
    : [];
  const pending = asOwner ? upcoming.filter((v) => v.status === "pending").length : 0;
  after(() => runReminders({ throttleMs: 10 * 60_000 }));

  const okText: Record<string, string> = {
    confirmata: L("Vizionarea e confirmată. Adresa exactă e mai jos și ți-am trimis-o în notificări.", "Your viewing is confirmed. The exact address is below and in your notifications."),
    trimisa: L("Cererea a fost trimisă. Primești adresa când confirmă proprietarul.", "Request sent. You will get the address once the owner confirms."),
    open_house: L("Te-ai înscris la open house.", "You are signed up for the open house."),
    traseu: L("Traseul e programat. Proprietarii au fost anunțați.", "Your route is booked. The owners have been told."),
  };

  const tab = (on: boolean) =>
    `rounded-full px-4 py-2 text-sm font-bold no-underline ${on ? "bg-ink-900 text-white" : "bg-ink-100 text-ink-900 hover:bg-ink-200"}`;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">{L("Vizionări", "Viewings")}</h1>
        {!asOwner && (
          <Link href="/vizionari/traseu" className={btnCls("accent")}>
            {L("Traseu de vizionări", "Viewing route")}{basket.length > 0 && ` (${basket.length})`}
          </Link>
        )}
      </div>
      {hasListings && (
        <nav className="flex gap-2" aria-label={L("Rol", "Role")}>
          <Link href="/vizionari" className={tab(!asOwner)}>{L("Vizionările mele", "My viewings")}</Link>
          <Link href="/vizionari?rol=proprietar" className={tab(asOwner)}>
            {L("La locuințele mele", "At my homes")}{pending > 0 && ` · ${pending} ${L("cereri", "requests")}`}
          </Link>
        </nav>
      )}
      {typeof ok === "string" && okText[ok] && (
        <p role="status" className="rounded-xl border border-gold-200 bg-gold-50 px-4 py-3 text-sm font-bold text-navy-700">✓ {okText[ok]}</p>
      )}

      {upcoming.length === 0 && (
        <div className="rounded-2xl border border-dashed border-ink-300 p-6 text-center text-ink-600">
          {asOwner ? (
            <>{L("Nicio vizionare programată. Verifică dacă ai setat orele la fiecare anunț.", "No viewings booked. Check that each listing has viewing hours set.")}{" "}
              <Link href="/proprietar" className="font-bold underline">{L("Anunțurile mele", "My listings")}</Link></>
          ) : (
            <>{L("Nicio vizionare programată. Alege o locuință și rezervă o oră liberă direct din anunț.", "No viewings booked. Pick a home and book a free time right on the listing.")}{" "}
              <Link href="/anunturi" className="font-bold underline">{L("Caută locuințe", "Find homes")}</Link></>
          )}
        </div>
      )}

      {byDay(upcoming).map(([day, rows]) => {
        const exact = rows.filter((v) => canSeeAddress(v) && v.geocodeStatus === "ok" && v.lat != null && v.lng != null);
        const route = routes.find((r) => rows.some((v) => v.routeId === r.id));
        return (
          <section key={day} className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold capitalize">{fmtDay(day, locale)}</h2>
              {!asOwner && exact.length > 1 && (
                <a href={googleMapsUrl(exact.map((v) => ({ lat: v.lat!, lng: v.lng! })), route?.travelMode ?? "masina")} target="_blank" rel="noreferrer" className="text-sm font-bold text-navy-700 underline">
                  {L("Tot traseul în Google Maps", "Whole route in Google Maps")}
                </a>
              )}
            </div>
            {rows.map((v, i) => {
              const r = v.routeId ? routes.find((x) => x.id === v.routeId) : undefined;
              const t = r?.plan.find((p) => p.id === v.listingId)?.t;
              const prevSameRoute = i > 0 && rows[i - 1].routeId === v.routeId && v.routeId;
              const note = prevSameRoute && t
                ? `${Math.max(1, Math.round(t / 60_000))} min ${r!.travelMode === "pe_jos" ? L("pe jos", "on foot") : L("cu mașina", "by car")}`
                : undefined;
              return <ViewingCard key={v.id} v={v} as={asOwner ? "owner" : "visitor"} L={L} locale={locale} travelNote={note} />;
            })}
          </section>
        );
      })}

      {past.length > 0 && (
        <details className="rounded-2xl border border-ink-200 p-4">
          <summary className="cursor-pointer font-bold">{L(`Trecute și anulate (${past.length})`, `Past and cancelled (${past.length})`)}</summary>
          <div className="mt-3 space-y-2">
            {past.map((v) => <ViewingCard key={v.id} v={v} as={asOwner ? "owner" : "visitor"} L={L} locale={locale} past />)}
          </div>
        </details>
      )}
    </div>
  );
}
