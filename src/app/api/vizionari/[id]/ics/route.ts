import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { SITE_URL } from "@/lib/notifications";
import { canSeeAddress } from "@/lib/viewings";
import { placeText } from "@/lib/ro-geo";

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/[\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");

/** Fișier de calendar (.ics) pentru o vizionare confirmată: merge în Google Calendar, Apple, Outlook. */
export async function GET(_: Request, ctx: RouteContext<"/api/vizionari/[id]/ics">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user || !/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const [v] = await sql<{ id: string; startsAt: Date; endsAt: Date; title: string; address: string; sector: string | null; locality: string | null; county: string; listingId: string; kind: string; status: string; ownerId: string }[]>`
    select v.id, v.starts_at, v.ends_at, v.kind, v.status, v.owner_id, l.title, p.address, p.sector, p.locality, p.county, l.id as listing_id
    from viewings v join listings l on l.id = v.listing_id join properties p on p.id = l.property_id
    where v.id = ${id} and v.status = 'confirmed' and (v.visitor_id = ${user.id} or v.owner_id = ${user.id})`;
  if (!v) return new Response("Not found", { status: 404 });
  const exact = v.ownerId === user.id || canSeeAddress(v);
  const where = !exact ? placeText(v, "ro") : [v.address, v.sector, v.locality && v.locality !== v.county ? v.locality : null, v.county].filter(Boolean).join(", ");
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Proprietari Verificati//Vizionari//RO",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${v.id}@proprietari-verificati`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(v.startsAt)}`,
    `DTEND:${stamp(v.endsAt)}`,
    `SUMMARY:${esc(`Vizionare: ${v.title}`)}`,
    `LOCATION:${esc(where)}`,
    `URL:${SITE_URL}/anunturi/${v.listingId}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT1H",
    "ACTION:DISPLAY",
    "DESCRIPTION:Vizionare",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  return new Response(body, {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": `attachment; filename="vizionare-${v.id.slice(0, 8)}.ics"`,
      "cache-control": "private, no-store",
    },
  });
}
