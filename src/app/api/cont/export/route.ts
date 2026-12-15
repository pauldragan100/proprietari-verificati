import { getCurrentUser, audit } from "@/lib/auth";
import { sql } from "@/lib/db";

/** Exportul datelor personale ale contului, în JSON (GDPR art. 15 și 20, PV-14). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("Neautentificat", { status: 401 });
  const id = user.id;
  const [account] = await sql`
    select id, email, full_name, phone, phone_verified_at, email_verified_at, role, status, locale, created_at,
           totp_enabled_at is not null as doi_factori
    from users where id = ${id}`;
  const data = {
    exportat_la: new Date().toISOString(),
    cont: account,
    verificari_identitate: await sql`select provider, status, verified_name, note, created_at, decided_at from identity_checks where user_id = ${id}`,
    locuinte: await sql`select * from properties where owner_id = ${id}`,
    verificari_proprietate: await sql`
      select oc.id, oc.property_id, oc.status, oc.extract_issued_on, oc.decision_reason, oc.created_at, oc.decided_at,
             (select json_agg(json_build_object('fisier', d.filename, 'marime', d.size_bytes, 'sha256', d.sha256)) from documents d where d.ownership_check_id = oc.id) as documente
      from ownership_checks oc where oc.user_id = ${id}`,
    anunturi: await sql`
      select l.*, (select count(*)::int from listing_photos p where p.listing_id = l.id) as poze from listings l where l.owner_id = ${id}`,
    conversatii: await sql`
      select c.id, c.listing_id, c.created_at,
             (select json_agg(json_build_object('eu', m.sender_id = ${id}, 'text', m.body, 'stare', m.status, 'la', m.created_at) order by m.created_at)
              from messages m where m.conversation_id = c.id) as mesaje
      from conversations c where c.buyer_id = ${id} or c.owner_id = ${id}`,
    vizionari: await sql`select id, listing_id, kind, starts_at, ends_at, status, note, created_at from viewings where visitor_id = ${id} or owner_id = ${id}`,
    favorite: await sql`select listing_id, created_at from favorites where user_id = ${id}`,
    alerte: await sql`select * from search_alerts where user_id = ${id}`,
    notificari: await sql`select kind, created_at, read_at from notifications where user_id = ${id}`,
    raportari_facute: await sql`select listing_id, reason, created_at from reports where reporter_id = ${id}`,
    jurnal: await sql`select action, target, created_at from audit_log where actor_id = ${id} order by created_at desc limit 1000`,
  };
  await audit(id, "date.exportate", id);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="datele-mele-${new Date().toISOString().slice(0, 10)}.json"`,
      "cache-control": "no-store",
    },
  });
}
