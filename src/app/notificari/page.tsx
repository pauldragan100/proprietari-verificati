import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getLocale, titleMeta } from "@/lib/locale";
import { makeL } from "@/lib/i18n";
import { listNotifications } from "@/lib/notifications";
import { after } from "next/server";
import { sql } from "@/lib/db";
import { fmtDateTime } from "@/lib/time";

export function generateMetadata() {
  return titleMeta("Notificări", "Notifications");
}

export default async function Page() {
  const user = await requireUser();
  const locale = await getLocale();
  const L = makeL(locale);
  const items = await listNotifications(user.id);
  // Deschiderea paginii le marchează citite (evidențierea rămâne la această afișare).
  if (items.some((n) => !n.readAt)) after(() => sql`update notifications set read_at = now() where user_id = ${user.id} and read_at is null`.then(() => undefined));
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">{L("Notificări", "Notifications")}</h1>
      </div>
      {items.length === 0 && <p className="text-sm text-ink-600">{L("Nicio notificare încă.", "No notifications yet.")}</p>}
      <ul className="space-y-2">
        {items.map((n) => {
          const inner = (
            <div className={`rounded-2xl border bg-white p-4 ${n.readAt ? "border-ink-200" : "border-gold-400"}`}>
              <div className="flex items-start justify-between gap-3">
                <b className={n.readAt ? "font-semibold" : "font-extrabold"}>{locale === "en" ? n.titleEn : n.titleRo}</b>
                {!n.readAt && <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-navy-700" aria-label={L("necitită", "unread")} />}
              </div>
              <p className="mt-1 whitespace-pre-line text-sm text-ink-700">{locale === "en" ? n.bodyEn : n.bodyRo}</p>
              <p className="mt-1.5 text-xs text-ink-500">{fmtDateTime(n.createdAt, locale)}</p>
            </div>
          );
          return <li key={n.id}>{n.link ? <Link href={n.link} className="block no-underline text-ink-900">{inner}</Link> : inner}</li>;
        })}
      </ul>
    </div>
  );
}
