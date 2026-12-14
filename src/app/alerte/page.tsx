import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { deleteAlert } from "@/app/actions/alerts";
import { btnCls, Card } from "@/components/ui";
import { formatPrice, type ListingMode } from "@/lib/text";

export const metadata = { title: "Alerte pe e-mail" };

type Alert = { id: string; mode: ListingMode; sector: string | null; rooms: number | null; maxPrice: number | null; q: string | null; sent: number };

function describe(a: Alert) {
  return [
    a.mode === "inchiriere" ? "De închiriat" : "De vânzare",
    a.sector ?? "toate zonele",
    a.rooms ? (a.rooms >= 4 ? "4+ camere" : a.rooms === 1 ? "1 cameră" : `${a.rooms} camere`) : null,
    a.maxPrice ? `până la ${formatPrice(a.maxPrice, a.mode)}` : null,
    a.q ? `„${a.q}”` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function searchHref(a: Alert) {
  const p = new URLSearchParams();
  if (a.mode === "inchiriere") p.set("tip", "inchiriere");
  if (a.sector) p.set("zona", a.sector);
  if (a.rooms) p.set("camere", String(a.rooms));
  if (a.maxPrice) p.set("pretMax", String(a.maxPrice));
  if (a.q) p.set("q", a.q);
  return `/anunturi?${p}`;
}

export default async function Page() {
  const user = await requireUser();
  const alerts = await sql<Alert[]>`
    select a.id, a.mode, a.sector, a.rooms, a.max_price, a.q,
           (select count(*)::int from alert_deliveries d where d.alert_id = a.id and d.status = 'sent') as sent
    from search_alerts a where a.user_id = ${user.id} and a.active order by a.created_at desc`;
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">Alerte pe e-mail</h1>
      <p className="mb-6 mt-1.5 text-ink-600">
        Când apare un anunț nou care se potrivește, îți scriem pe {user.email}. Creezi o alertă din pagina de căutare.
      </p>
      {alerts.length === 0 ? (
        <div className="rounded-[20px] border-[1.5px] border-dashed border-ink-300 p-10 text-center">
          <p className="mb-4 text-ink-600">Nicio alertă activă.</p>
          <Link href="/anunturi" className={btnCls("primary")}>Caută și creează o alertă</Link>
        </div>
      ) : (
        <div className="space-y-3">
          {alerts.map((a) => (
            <Card key={a.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <Link href={searchHref(a)} className="font-bold text-ink-900">{describe(a)}</Link>
                <p className="text-sm text-ink-600">{a.sent === 1 ? "1 e-mail trimis" : `${a.sent} e-mailuri trimise`}</p>
              </div>
              <form action={deleteAlert}>
                <input type="hidden" name="id" value={a.id} />
                <button className={btnCls("ghost", "min-h-10 text-sm")}>Oprește alerta</button>
              </form>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
