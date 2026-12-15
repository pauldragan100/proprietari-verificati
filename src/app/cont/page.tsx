import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ActionForm, Submit } from "@/components/form";
import { Card, Field, btnCls, inputCls } from "@/components/ui";
import { updateProfile, requestAccountDeletion } from "@/app/actions/account";
import { logoutEverywhere, resendEmailConfirmation } from "@/app/actions/auth";
import { emailConfigured } from "@/lib/email";
import { getL, titleMeta } from "@/lib/locale";

export function generateMetadata() {
  return titleMeta("Contul meu", "My account");
}

/** Datele contului, securitate și drepturile GDPR (PV-14). */
export default async function Page() {
  const user = await requireUser();
  const L = await getL();
  const [u] = await sql<{ phone: string | null; idApproved: boolean; createdAt: Date }[]>`
    select phone, created_at,
           exists(select 1 from identity_checks where user_id = ${user.id} and status = 'approved') as id_approved
    from users where id = ${user.id}`;
  const h2 = "text-lg font-extrabold";
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">{L("Contul meu", "My account")}</h1>

      <Card>
        <h2 className={h2}>{L("Datele tale", "Your details")}</h2>
        <p className="mb-4 text-sm text-ink-600">
          E-mail: <b>{user.email}</b>{" "}
          {user.emailVerified ? (
            <span className="text-navy-700">✓ {L("confirmat", "confirmed")}</span>
          ) : (
            <span className="text-amber-800">{L("neconfirmat", "not confirmed")}</span>
          )}
        </p>
        {!user.emailVerified && emailConfigured() && (
          <ActionForm action={resendEmailConfirmation} className="mb-4">
            <Submit variant="ghost">{L("Retrimite linkul de confirmare", "Resend the confirmation link")}</Submit>
          </ActionForm>
        )}
        <ActionForm action={updateProfile}>
          <Field
            label={L("Nume complet", "Full name")}
            hint={u.idApproved ? L("Identitatea e confirmată: numele nu se mai poate schimba de aici.", "Your identity is confirmed: the name can no longer be changed here.") : undefined}
          >
            <input name="fullName" defaultValue={user.fullName} required readOnly={u.idApproved} autoComplete="name" className={inputCls} />
          </Field>
          <Field label={L("Telefon mobil", "Mobile phone")}>
            <input name="phone" type="tel" defaultValue={u.phone ?? ""} required autoComplete="tel" className={inputCls} />
          </Field>
          <Submit>{L("Salvează", "Save")}</Submit>
        </ActionForm>
      </Card>

      <Card>
        <h2 className={h2}>{L("Securitate", "Security")}</h2>
        <div className="mt-3 flex flex-wrap gap-3">
          <Link href="/cont/parola" className={btnCls("ghost")}>{L("Schimbă parola", "Change password")}</Link>
          <Link href="/cont/2fa" className={btnCls("ghost")}>
            {user.totpEnabled ? L("2FA activ ✓", "2FA on ✓") : L("Activează 2FA", "Turn on 2FA")}
          </Link>
          <form action={logoutEverywhere}>
            <button className={btnCls("ghost")}>{L("Ieși de pe toate dispozitivele", "Log out everywhere")}</button>
          </form>
        </div>
      </Card>

      <Card>
        <h2 className={h2}>{L("Datele tale personale (GDPR)", "Your personal data (GDPR)")}</h2>
        <p className="mt-2 text-sm text-ink-600">
          {L(
            "Poți descărca oricând o copie a datelor tale: cont, locuințe, anunțuri, mesaje, vizionări, favorite, alerte și notificări.",
            "You can download a copy of your data at any time: account, homes, listings, messages, viewings, favourites, alerts and notifications.",
          )}
        </p>
        <a href="/api/cont/export" className={btnCls("ghost", "mt-3")} download>
          {L("Descarcă datele mele (JSON)", "Download my data (JSON)")}
        </a>
        <p className="mt-3 text-sm text-ink-600">
          {L("Pentru alte cereri (rectificare, restricționare, opoziție) vezi ", "For other requests (rectification, restriction, objection) see ")}
          <Link href="/confidentialitate" className="underline">{L("politica de confidențialitate", "the privacy policy")}</Link>.
        </p>
      </Card>

      {user.role !== "admin" && (
        <Card>
          <h2 className={`${h2} text-red-800`}>{L("Șterge contul", "Delete account")}</h2>
          <p className="mt-2 text-sm text-ink-600">
            {L(
              "Contul se închide imediat, anunțurile se retrag și vizionările viitoare se anulează. După 14 zile ștergem definitiv datele tale (cont, locuințe, documente, anunțuri, mesaje). Păstrăm doar ce cere legea și amprentele extraselor CF (fără date personale), pentru prevenirea fraudelor.",
              "Your account closes at once, listings are withdrawn and future viewings cancelled. After 14 days we permanently delete your data (account, homes, documents, listings, messages). We keep only what the law requires and the fingerprints of land-register extracts (no personal data), to prevent fraud.",
            )}
          </p>
          <ActionForm action={requestAccountDeletion} className="mt-3 space-y-3">
            <Field label={L("Parola", "Password")}>
              <input name="password" type="password" required autoComplete="current-password" className={inputCls} />
            </Field>
            <Field label={L("Scrie STERGE ca să confirmi", "Type STERGE to confirm")}>
              <input name="confirm" required autoComplete="off" className={inputCls} />
            </Field>
            <Submit variant="danger">{L("Șterge contul", "Delete account")}</Submit>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
