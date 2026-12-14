import "server-only";
import { sql } from "./db";
import { sendEmail } from "./email";
import { formatPrice, type ListingMode } from "./text";
import { makeL, type Locale } from "./i18n";
import { placeText } from "./ro-geo";

const SITE_URL = process.env.SITE_URL ?? "https://proprietari-verificati.onrender.com";

type Match = { alertId: string; email: string; fullName: string; locale: Locale };

/**
 * Anunțul tocmai a fost publicat: trimite câte un e-mail fiecărei alerte care se potrivește,
 * în limba aleasă de destinatar. Fiecare alertă primește un anunț o singură dată (alert_deliveries).
 */
export async function notifyAlerts(listingId: string): Promise<void> {
  const [l] = await sql<{
    id: string; title: string; mode: ListingMode; priceEur: number; rooms: number;
    county: string; locality: string | null; sector: string | null; text: string; ownerId: string;
  }[]>`
    select l.id, l.title, l.mode, l.price_eur, l.rooms, p.county, p.locality, p.sector, l.owner_id,
           l.title || ' ' || l.description || ' ' || p.county || ' ' || coalesce(p.locality, '') || ' ' || coalesce(p.sector, '') as text
    from listings l join properties p on p.id = l.property_id
    where l.id = ${listingId} and l.status = 'published'`;
  if (!l) return;

  const matches = await sql<Match[]>`
    select a.id as alert_id, u.email, u.full_name, u.locale
    from search_alerts a join users u on u.id = a.user_id and u.status = 'active'
    where a.active and a.mode = ${l.mode} and a.user_id <> ${l.ownerId}
      and (a.county is null or a.county = ${l.county})
      and (a.sector is null or a.sector = ${l.sector})
      and (a.rooms is null or (a.rooms >= 4 and ${l.rooms} >= 4) or a.rooms = ${l.rooms})
      and (a.max_price is null or ${l.priceEur} <= a.max_price)
      and (a.q is null or position(lower(a.q) in lower(${l.text})) > 0)
      and not exists (select 1 from alert_deliveries d where d.alert_id = a.id and d.listing_id = ${l.id})`;

  for (const m of matches) {
    const L = makeL(m.locale);
    const url = `${SITE_URL}/anunturi/${l.id}`;
    const status = await sendEmail({
      to: m.email,
      subject: L(`Anunț nou: ${l.title}`, `New listing: ${l.title}`),
      text: [
        L(`Bună, ${m.fullName.split(" ")[0]}!`, `Hi ${m.fullName.split(" ")[0]},`),
        "",
        L("A apărut un anunț nou care se potrivește cu alerta ta:", "A new listing matches your alert:"),
        `${l.title} · ${formatPrice(l.priceEur, l.mode, m.locale)} · ${placeText(l, m.locale)}`,
        url,
        "",
        L(
          "Proprietarul este verificat (identitate și extras de carte funciară). Fără comision.",
          "The owner is verified (ID and land register extract). No commission.",
        ),
        "",
        L(`Nu mai vrei aceste e-mailuri? Oprește alerta aici: ${SITE_URL}/alerte`, `Don't want these e-mails? Stop the alert here: ${SITE_URL}/alerte`),
      ].join("\n"),
    });
    await sql`insert into alert_deliveries (alert_id, listing_id, status) values (${m.alertId}, ${l.id}, ${status})
              on conflict do nothing`;
  }
}
