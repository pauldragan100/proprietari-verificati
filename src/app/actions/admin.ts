"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { audit, requireUser } from "@/lib/auth";
import { hasConflicts, ownershipConflicts } from "@/lib/owner";
import { after } from "next/server";
import { notifyAlerts } from "@/lib/alerts";
import { notify } from "@/lib/notifications";
import { onOwnerVerified } from "@/lib/staged";
import { reactivateUser, revokeIdentity, revokeOwnership, suspendUser } from "@/lib/moderation";

export async function decideOwnershipCheck(data: FormData) {
  const admin = await requireUser(["admin"]);
  const id = String(data.get("id"));
  const decision = String(data.get("decision"));
  const reason = String(data.get("reason") ?? "").trim();
  if (!["approved", "rejected"].includes(decision)) return;
  if (decision === "rejected" && reason.length < 5) redirect(`/admin/caz/${id}?eroare=motiv`);

  const [c] = await sql<{ userId: string }[]>`
    select user_id from ownership_checks where id = ${id} and status in ('submitted', 'manual_review')`;
  if (!c) redirect("/admin");
  // Același CF sau același document la alt cont: aprobarea cere o confirmare explicită (PV-02, PV-06).
  if (decision === "approved" && hasConflicts(await ownershipConflicts(id)) && data.get("confirmConflict") !== "on")
    redirect(`/admin/caz/${id}?eroare=conflict`);
  // Identitatea se confirmă doar cu dovadă: cum a fost văzut actul (PV-01).
  const identityEvidence = String(data.get("identityEvidence") ?? "").trim();
  const approveIdentity = decision === "approved" && data.get("approveIdentity") === "on";
  if (approveIdentity && identityEvidence.length < 10) redirect(`/admin/caz/${id}?eroare=dovada`);

  await sql.begin(async (tx) => {
    await tx`update ownership_checks set status = ${decision}, decision_reason = ${reason || null},
             reviewer_id = ${admin.id}, decided_at = now() where id = ${id}`;
    // Identitatea se confirmă odată cu extrasul (până vine KYC automat).
    if (approveIdentity) {
      await tx`update identity_checks set status = 'approved', decided_at = now(), note = ${`confirmată manual: ${identityEvidence}`.slice(0, 500)}
               where user_id = ${c.userId} and status = 'pending'`;
    }
    // Minimizarea datelor: extrasul se șterge după decizie.
    await tx`delete from documents where ownership_check_id = ${id}`;
  });
  await audit(admin.id, `verificare.${decision}`, id, { reason });
  // Anunțurile pregătite de echipă pierd eticheta „în curs de verificare” când proprietarul e verificat.
  if (decision === "approved") await onOwnerVerified(c.userId);
  revalidatePath("/admin");
  redirect("/admin");
}

export async function decideIdentity(data: FormData) {
  const admin = await requireUser(["admin"]);
  const id = String(data.get("id"));
  const decision = String(data.get("decision"));
  if (!["approved", "declined"].includes(decision)) return;
  const note = String(data.get("note") ?? "").trim() || null;
  // Fără dovadă (cum a fost văzut actul de identitate) nu se confirmă nimic (PV-01).
  if (decision === "approved" && (!note || note.length < 10)) redirect("/admin?eroare=dovada");
  const [ic] = await sql<{ userId: string }[]>`update identity_checks set status = ${decision}, note = ${note}, decided_at = now()
            where id = ${id} and status = 'pending' returning user_id`;
  await audit(admin.id, `identitate.${decision}`, id);
  if (ic && decision === "approved") await onOwnerVerified(ic.userId);
  revalidatePath("/admin");
}

export async function clearListingFlags(data: FormData) {
  const admin = await requireUser(["admin"]);
  const id = String(data.get("id"));
  const action = String(data.get("action"));
  if (action === "clear") await sql`update listings set flags = '{}' where id = ${id}`;
  else if (action === "remove") await sql`update listings set status = 'removed' where id = ${id}`;
  await audit(admin.id, `anunt.semnal.${action}`, id);
  revalidatePath("/admin");
}

export async function decideReport(data: FormData) {
  const admin = await requireUser(["admin"]);
  const id = String(data.get("id"));
  const decision = String(data.get("decision"));
  if (!["confirmed", "dismissed"].includes(decision)) return;
  const [r] = await sql<{ listingId: string | null }[]>`
    update reports set status = ${decision} where id = ${id} and status = 'open' returning listing_id`;
  if (r?.listingId && decision === "confirmed") {
    // Raport confirmat: anunțul jos și contul suspendat.
    const [l] = await sql<{ ownerId: string }[]>`update listings set status = 'removed' where id = ${r.listingId} returning owner_id`;
    if (l) await suspendUser(l.ownerId, admin.id, "anunț raportat și confirmat de echipă");
  }
  await audit(admin.id, `raport.${decision}`, id);
  revalidatePath("/admin");
}

export async function rerunAi(data: FormData) {
  const admin = await requireUser(["admin"]);
  const id = String(data.get("id"));
  const { runOwnershipCheck } = await import("@/lib/checks");
  await runOwnershipCheck(id);
  await audit(admin.id, "verificare.ai.reluata", id);
  revalidatePath(`/admin/caz/${id}`);
}

/** Aprobarea sau respingerea unui anunț din coadă (PV-09). */
export async function decideListing(data: FormData) {
  const admin = await requireUser(["admin"]);
  const id = String(data.get("id"));
  const decision = String(data.get("decision"));
  const reason = String(data.get("reason") ?? "").trim().slice(0, 500);
  if (decision === "approved") {
    const [before] = await sql<{ publishedAt: Date | null }[]>`select published_at from listings where id = ${id}`;
    const [l] = await sql<{ ownerId: string; title: string }[]>`
      update listings set status = 'published', approved_at = now(), flags = '{}', review_reason = null, updated_at = now(),
        published_at = coalesce(published_at, now())
      where id = ${id} and status = 'pending_review'
      returning owner_id, title`;
    if (!l) redirect("/admin");
    await notify(l.ownerId, {
      kind: "anunt.aprobat",
      ro: { title: "Anunțul tău e publicat", body: `„${l.title}” a fost verificat și e acum vizibil.` },
      en: { title: "Your listing is live", body: `“${l.title}” has been checked and is now visible.` },
      link: `/anunturi/${id}`,
    });
    if (!before?.publishedAt) after(() => notifyAlerts(id));
  } else if (decision === "rejected") {
    if (reason.length < 5) redirect("/admin?eroare=motiv_anunt");
    const [l] = await sql<{ ownerId: string; title: string }[]>`
      update listings set status = 'paused', review_reason = ${`respins: ${reason}`}, updated_at = now()
      where id = ${id} and status = 'pending_review' returning owner_id, title`;
    if (!l) redirect("/admin");
    await notify(l.ownerId, {
      kind: "anunt.respins",
      ro: { title: "Anunțul nu a fost aprobat", body: `„${l.title}”: ${reason}. Poți corecta anunțul și îl poți trimite din nou.` },
      en: { title: "Your listing was not approved", body: `“${l.title}”: ${reason}. You can correct it and send it again.` },
      link: "/proprietar",
    });
  } else return;
  await audit(admin.id, `anunt.aprobare.${decision}`, id, { reason });
  revalidatePath("/admin");
  revalidatePath("/anunturi");
}

/** Acțiunile din pagina unui utilizator (PV-24). Fiecare cere un motiv, care ajunge la utilizator și în jurnal. */
export async function adminUserAction(data: FormData) {
  const admin = await requireUser(["admin"]);
  const userId = String(data.get("userId"));
  const action = String(data.get("action"));
  const reason = String(data.get("reason") ?? "").trim().slice(0, 500);
  if (!/^[0-9a-f-]{36}$/.test(userId)) return;
  if (reason.length < 5) redirect(`/admin/utilizator/${userId}?eroare=motiv`);
  if (action === "suspend") await suspendUser(userId, admin.id, reason);
  else if (action === "reactivate") await reactivateUser(userId, admin.id, reason);
  else if (action === "revoke_identity") await revokeIdentity(userId, admin.id, reason);
  else if (action === "revoke_ownership") await revokeOwnership(String(data.get("checkId")), admin.id, reason);
  revalidatePath(`/admin/utilizator/${userId}`);
  redirect(`/admin/utilizator/${userId}?ok=1`);
}

export async function closeContactRequest(data: FormData) {
  const admin = await requireUser(["admin"]);
  const id = String(data.get("id"));
  const note = String(data.get("note") ?? "").trim().slice(0, 1000) || null;
  await sql`update contact_requests set status = 'closed', closed_at = now(), admin_note = ${note} where id = ${id}`;
  await audit(admin.id, "contact.inchis", id);
  revalidatePath("/admin");
}
