import "server-only";
import { sql } from "./db";
import { audit } from "./auth";

/** Șterge definitiv conturile cu cerere de ștergere mai veche de 14 zile (PV-14). Rulează din cron. */
export async function runAccountDeletions(): Promise<number> {
  const due = await sql<{ id: string }[]>`
    select id from users where status = 'closed' and deletion_requested_at < now() - interval '14 days' and role <> 'admin'`;
  for (const { id } of due) {
    await sql.begin(async (tx) => {
      await tx`
        insert into fraud_fingerprints (cf_key, county, document_sha256, reason)
        select upper(regexp_replace(p.cf_number, '\\s', '', 'g')), p.county, oc.document_sha256, 'cont șters'
        from ownership_checks oc join properties p on p.id = oc.property_id
        where oc.user_id = ${id}`;
      await tx`delete from users where id = ${id}`;
    });
    await audit(null, "cont.sters_definitiv", id);
  }
  return due.length;
}

/** Duratele de păstrare din politica de confidențialitate. Rulează din cron. */
export async function runRetention() {
  await sql`delete from auth_attempts where created_at < now() - interval '1 day'`;
  await sql`delete from email_verifications where expires_at < now() - interval '7 days'`;
  await sql`delete from password_resets where expires_at < now() - interval '7 days'`;
  await sql`delete from audit_log where created_at < now() - interval '12 months'`;
  await sql`delete from notifications where created_at < now() - interval '12 months'`;
  await sql`delete from viewings where ends_at < now() - interval '12 months'`;
  await sql`delete from contact_requests where created_at < now() - interval '24 months'`;
  // Conversațiile cu agentul virtual se păstrează 30 de zile; costurile AI (fără conținut), 12 luni.
  await sql`delete from assistant_chats where updated_at < now() - interval '30 days'`;
  await sql`delete from ai_usage where created_at < now() - interval '12 months'`;
}
