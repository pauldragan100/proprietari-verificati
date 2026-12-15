import "server-only";
import { sql } from "./db";
import { audit, revokeSessions } from "./auth";
import { notify } from "./notifications";
import { contactHint } from "./site";

/**
 * Suspendarea unui cont (PV-22, PV-24): toate anunțurile lui ies din căutare și din pagina publică,
 * vizionările viitoare se anulează, sesiunile se închid, iar titularul primește motivul și calea de contestare.
 */
export async function suspendUser(userId: string, adminId: string, reason: string) {
  await notify(userId, {
    kind: "cont.suspendat",
    ro: {
      title: "Contul tău a fost suspendat",
      body: `Motiv: ${reason}. Anunțurile tale nu mai sunt vizibile. Dacă crezi că e o greșeală, scrie-ne ${contactHint("ro")} în 30 de zile; un om analizează contestația.`,
    },
    en: {
      title: "Your account has been suspended",
      body: `Reason: ${reason}. Your listings are no longer visible. If you think this is a mistake, write to us ${contactHint("en")} within 30 days; a person will review your appeal.`,
    },
  });
  await sql.begin(async (tx) => {
    await tx`update users set status = 'suspended' where id = ${userId} and role <> 'admin'`;
    await tx`update listings set status = 'paused', flags = array_append(flags, 'cont suspendat')
             where owner_id = ${userId} and status in ('published', 'pending_review')`;
    await tx`update viewings set status = 'cancelled', cancel_reason = 'cont suspendat'
             where (owner_id = ${userId} or visitor_id = ${userId}) and status in ('pending', 'confirmed') and starts_at > now()`;
  });
  await revokeSessions(userId);
  await audit(adminId, "cont.suspendat", userId, { motiv: reason });
}

export async function reactivateUser(userId: string, adminId: string, note: string) {
  await sql`update users set status = 'active' where id = ${userId} and status = 'suspended'`;
  await sql`update listings set flags = array_remove(flags, 'cont suspendat') where owner_id = ${userId}`;
  await notify(userId, {
    kind: "cont.reactivat",
    ro: { title: "Contul tău a fost reactivat", body: "Poți intra din nou în cont. Anunțurile rămân oprite până le republici." },
    en: { title: "Your account has been reactivated", body: "You can log in again. Your listings stay paused until you publish them again." },
  });
  await audit(adminId, "cont.reactivat", userId, { nota: note });
}

/** Retragerea statutului de „proprietar verificat” pentru o locuință (vândută, extras contestat etc.). */
export async function revokeOwnership(checkId: string, adminId: string, reason: string) {
  const [c] = await sql<{ userId: string; propertyId: string }[]>`
    update ownership_checks set status = 'rejected', decision_reason = ${`revocat: ${reason}`}, decided_at = now(), reviewer_id = ${adminId}
    where id = ${checkId} and status = 'approved' returning user_id, property_id`;
  if (!c) return;
  await sql`update listings set status = 'paused' where property_id = ${c.propertyId} and status in ('published', 'pending_review')`;
  await notify(c.userId, {
    kind: "verificare.revocata",
    ro: { title: "Verificarea locuinței a fost retrasă", body: `Motiv: ${reason}. Anunțurile pentru această locuință au fost oprite. Pentru contestație scrie-ne ${contactHint("ro")}.` },
    en: { title: "The verification of your home was withdrawn", body: `Reason: ${reason}. Listings for this home were paused. To appeal, write to us ${contactHint("en")}.` },
  });
  await audit(adminId, "verificare.revocata", checkId, { motiv: reason });
}

/** Retragerea identității confirmate (de ex. dovadă falsă descoperită ulterior). */
export async function revokeIdentity(userId: string, adminId: string, reason: string) {
  await sql`update identity_checks set status = 'declined', note = ${`revocat: ${reason}`}, decided_at = now()
            where user_id = ${userId} and status = 'approved'`;
  await sql`update listings set status = 'paused' where owner_id = ${userId} and status in ('published', 'pending_review')`;
  await audit(adminId, "identitate.revocata", userId, { motiv: reason });
}
