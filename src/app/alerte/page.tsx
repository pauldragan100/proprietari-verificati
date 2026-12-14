import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { deleteAlert } from "@/app/actions/alerts";
import { btnCls, Card } from "@/components/ui";
import { formatPrice, type ListingMode } from "@/lib/text";
import { getLocale, titleMeta } from "@/lib/locale";
import { makeL, type Locale } from "@/lib/i18n";
import { placeText } from "@/lib/ro-geo";

export function generateMetadata() {
  return titleMeta("Alerte pe e-mail", "E-mail alerts");
}

type Alert = { id: string; mode: ListingMode; county: string | null; sector: string | null; rooms: number | null; maxPrice: number | null; q: string | null; sent: number };

function describe(a: Alert, locale: Locale) {
  const L = makeL(locale);
  return [
    a.mode === "inchiriere" ? L("De închiriat", "For rent") : L("De vânzare", "For sale"),
    a.county ? placeText({ county: a.county, locality: null, sector: a.sector }, locale) : L("toată țara", "all of Romania"),
    a.rooms ? (a.rooms >= 4 ? L("4+ camere", "4+ rooms") : a.rooms === 1 ? L("1 cameră", "1 room") : L(`${a.rooms} camere`, `${a.rooms} rooms`)) : null,
    a.maxPrice ? `${L("până la", "up to")} ${formatPrice(a.maxPrice, a.mode, locale)}` : null,
    a.q ? `„${a.q}”` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function searchHref(a: Alert) {
  const p = new URLSearchParams();
  if (a.mode === "inchiriere") p.set("tip", "inchiriere");
  if (a.county) p.set("judet", a.county);
  if (a.sector) p.set("zona", a.sector);
  if (a.rooms) p.set("camere", String(a.rooms));
  if (a.maxPrice) p.set("pretMax", String(a.maxPrice));
  if (a.q) p.set("q", a.q);
  return `/anunturi?${p}`;
}

export default async function Page() {
  const user = await requireUser();
  const locale = await getLocale();
  const L = makeL(locale);
  const alerts = await sql<Alert[]>`
    select a.id, a.mode, a.county, a.sector, a.rooms, a.max_price, a.q,
           (select count(*)::int from alert_deliveries d where d.alert_id = a.id and d.status = 'sent') as sent
    from search_alerts a where a.user_id = ${user.id} and a.active order by a.created_at desc`;
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">{L("Alerte pe e-mail", "E-mail alerts")}</h1>
      <p className="mb-6 mt-1.5 text-ink-600">
        {L("Când apare un anunț nou care se potrivește, îți scriem pe", "When a matching new listing appears, we e-mail")} {user.email}.{" "}
        {L("Creezi o alertă din pagina de căutare.", "You create an alert from the search page.")}
      </p>
      {alerts.length === 0 ? (
        <div className="rounded-[20px] border-[1.5px] border-dashed border-ink-300 p-10 text-center">
          <p className="mb-4 text-ink-600">{L("Nicio alertă activă.", "No active alerts.")}</p>
          <Link href="/anunturi" className={btnCls("primary")}>{L("Caută și creează o alertă", "Search and create an alert")}</Link>
        </div>
      ) : (
        <div className="space-y-3">
          {alerts.map((a) => (
            <Card key={a.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <Link href={searchHref(a)} className="font-bold text-ink-900">{describe(a, locale)}</Link>
                <p className="text-sm text-ink-600">{a.sent === 1 ? L("1 e-mail trimis", "1 e-mail sent") : L(`${a.sent} e-mailuri trimise`, `${a.sent} e-mails sent`)}</p>
              </div>
              <form action={deleteAlert}>
                <input type="hidden" name="id" value={a.id} />
                <button className={btnCls("ghost", "min-h-10 text-sm")}>{L("Oprește alerta", "Stop alert")}</button>
              </form>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
