"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { audit, requireUser, revokeSessions } from "@/lib/auth";
import { getSession } from "@/lib/session";
import { getL } from "@/lib/locale";
import type { FormState } from "@/components/form";

/** Modificarea datelor de profil (PV-14). Numele nu se mai schimbă după confirmarea identității. */
export async function updateProfile(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser();
  const L = await getL();
  const fullName = String(data.get("fullName") ?? "").trim().slice(0, 120);
  const phone = String(data.get("phone") ?? "").trim().replace(/^\+40/, "0");
  if (fullName.length < 3) return { error: L("Scrie numele complet.", "Write your full name.") };
  if (!/^07\d{8}$/.test(phone)) return { error: L("Telefonul trebuie să fie un număr de mobil românesc (07xxxxxxxx).", "The phone must be a Romanian mobile number (07xxxxxxxx).") };
  const [cur] = await sql<{ fullName: string; phone: string | null; idApproved: boolean }[]>`
    select full_name, phone,
           exists(select 1 from identity_checks where user_id = ${user.id} and status = 'approved') as id_approved
    from users where id = ${user.id}`;
  if (fullName !== cur.fullName && cur.idApproved)
    return {
      error: L(
        "Numele nu se poate schimba după confirmarea identității. Scrie-ne și îl corectăm după o nouă verificare.",
        "Your name cannot be changed after identity confirmation. Write to us and we will correct it after a new check.",
      ),
    };
  if (phone !== cur.phone) {
    const [used] = await sql`select 1 from users where phone = ${phone} and id <> ${user.id} and status = 'active'`;
    if (used) return { error: L("Numărul de telefon e folosit deja de alt cont.", "This phone number is already used by another account.") };
  }
  await sql`update users set full_name = ${fullName}, phone = ${phone},
            phone_verified_at = case when phone is distinct from ${phone} then null else phone_verified_at end
            where id = ${user.id}`;
  await audit(user.id, "profil.modificat", user.id, { nume: fullName !== cur.fullName, telefon: phone !== cur.phone });
  revalidatePath("/cont");
  return { ok: L("Datele au fost salvate.", "Your details have been saved.") };
}

/**
 * Cererea de ștergere a contului (PV-14): contul se închide imediat, anunțurile se retrag,
 * iar datele se șterg definitiv după 14 zile (vezi runAccountDeletions). Cererea se poate anula scriindu-ne.
 */
export async function requestAccountDeletion(_: FormState, data: FormData): Promise<FormState> {
  const user = await requireUser();
  const L = await getL();
  if (user.role === "admin") return { error: L("Contul de administrator nu se poate șterge de aici.", "The administrator account cannot be deleted here.") };
  if (data.get("confirm") !== "STERGE") return { error: L("Scrie STERGE (cu majuscule) ca să confirmi.", "Type STERGE (in capitals) to confirm.") };
  const [u] = await sql<{ passwordHash: string }[]>`select password_hash from users where id = ${user.id}`;
  if (!(await bcrypt.compare(String(data.get("password") ?? ""), u.passwordHash))) return { error: L("Parola nu e corectă.", "The password is not correct.") };
  await sql.begin(async (tx) => {
    await tx`update users set status = 'closed', deletion_requested_at = now() where id = ${user.id}`;
    await tx`update listings set status = 'paused' where owner_id = ${user.id} and status = 'published'`;
    await tx`update viewings set status = 'cancelled', cancelled_by = ${user.id}, cancel_reason = 'cont șters'
             where (visitor_id = ${user.id} or owner_id = ${user.id}) and status in ('pending', 'confirmed') and starts_at > now()`;
  });
  await revokeSessions(user.id);
  await audit(user.id, "cont.stergere_ceruta", user.id);
  const session = await getSession();
  session.destroy();
  redirect("/?cont=sters");
}
