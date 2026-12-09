"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { audit, requireUser } from "@/lib/auth";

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

  await sql.begin(async (tx) => {
    await tx`update ownership_checks set status = ${decision}, decision_reason = ${reason || null},
             reviewer_id = ${admin.id}, decided_at = now() where id = ${id}`;
    // Identitatea se confirmă odată cu extrasul (până vine KYC automat).
    if (data.get("approveIdentity") === "on") {
      await tx`update identity_checks set status = 'approved', decided_at = now(), note = 'confirmată manual'
               where user_id = ${c.userId} and status = 'pending'`;
    }
    // Minimizarea datelor: extrasul se șterge după decizie.
    await tx`delete from documents where ownership_check_id = ${id}`;
  });
  await audit(admin.id, `verificare.${decision}`, id, { reason });
  revalidatePath("/admin");
  redirect("/admin");
}

export async function decideIdentity(data: FormData) {
  const admin = await requireUser(["admin"]);
  const id = String(data.get("id"));
  const decision = String(data.get("decision"));
  if (!["approved", "declined"].includes(decision)) return;
  const note = String(data.get("note") ?? "").trim() || null;
  await sql`update identity_checks set status = ${decision}, note = ${note}, decided_at = now()
            where id = ${id} and status = 'pending'`;
  await audit(admin.id, `identitate.${decision}`, id);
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
    await sql`update listings set status = 'removed' where id = ${r.listingId}`;
    await sql`update users set status = 'suspended' where id = (select owner_id from listings where id = ${r.listingId})`;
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
