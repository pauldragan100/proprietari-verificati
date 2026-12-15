import "server-only";
import { sql } from "./db";
import { audit } from "./auth";
import { readLandRegistryExtract } from "./ai";
import { decideOwnership } from "./verification";
import { onOwnerVerified } from "./staged";

export const autoApproveEnabled = () => process.env.AI_AUTO_APPROVE === "true";

/**
 * Rulează citirea AI pe extrasul unui caz încă deschis și aplică regula de decizie.
 * Se poate relua oricând din panoul de revizuire.
 */
export async function runOwnershipCheck(checkId: string) {
  const [c] = await sql<{ id: string; userId: string; cfNumber: string; isCoOwner: boolean; status: string }[]>`
    select oc.id, oc.user_id, p.cf_number, oc.is_co_owner, oc.status
    from ownership_checks oc join properties p on p.id = oc.property_id where oc.id = ${checkId}`;
  if (!c || !["submitted", "manual_review"].includes(c.status)) return;
  const [doc] = await sql<{ data: Buffer }[]>`select data from documents where ownership_check_id = ${checkId} limit 1`;
  if (!doc) return;
  const [identity] = await sql<{ verifiedName: string | null; status: string }[]>`
    select verified_name, status from identity_checks where user_id = ${c.userId} order by created_at desc limit 1`;

  const reading = await readLandRegistryExtract(doc.data);
  const decision = decideOwnership({
    reading,
    identityName: identity?.verifiedName ?? null,
    identityApproved: identity?.status === "approved",
    cfNumber: c.cfNumber,
    isCoOwner: c.isCoOwner,
    autoApprove: autoApproveEnabled(),
  });
  const { analysis, ...summary } = reading ?? { analysis: null };
  await sql`
    update ownership_checks set
      status = ${decision.status},
      ai_result = ${reading ? sql.json({ ...summary, analysis } as never) : null},
      ai_flags = ${decision.flags},
      extract_issued_on = ${reading?.issuedOn ?? null},
      decision_reason = ${decision.reason ?? null},
      decided_at = ${decision.status === "manual_review" ? null : new Date()}
    where id = ${checkId} and status in ('submitted', 'manual_review')`;
  if (decision.status !== "manual_review") await sql`delete from documents where ownership_check_id = ${checkId}`;
  await audit(null, "verificare.ai", checkId, { decision: decision.status, flags: decision.flags });
  if (decision.status === "approved") await onOwnerVerified(c.userId);
}
