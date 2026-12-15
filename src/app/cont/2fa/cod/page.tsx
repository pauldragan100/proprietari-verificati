import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { ActionForm, Submit } from "@/components/form";
import { Card, Field, inputCls } from "@/components/ui";
import { verifySecondFactor } from "@/app/actions/auth";
import { getL, titleMeta } from "@/lib/locale";

export function generateMetadata() {
  return titleMeta("Codul de verificare", "Verification code");
}

export default async function Page() {
  const session = await getSession();
  if (!session.pending2fa) redirect("/cont/autentificare");
  const L = await getL();
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">{L("Codul de verificare", "Verification code")}</h1>
      <Card>
        <ActionForm action={verifySecondFactor}>
          <Field
            label={L("Codul de 6 cifre din aplicația de autentificare", "The 6-digit code from your authenticator app")}
            hint={L("Ai pierdut telefonul? Folosește un cod de rezervă (xxxx-xxxx).", "Lost your phone? Use a backup code (xxxx-xxxx).")}
          >
            <input name="code" autoComplete="one-time-code" required autoFocus maxLength={9} className={inputCls} />
          </Field>
          <Submit>{L("Continuă", "Continue")}</Submit>
        </ActionForm>
      </Card>
    </div>
  );
}
