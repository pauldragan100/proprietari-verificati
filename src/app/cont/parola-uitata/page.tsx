import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Card, Field, inputCls } from "@/components/ui";
import { requestPasswordReset } from "@/app/actions/password";
import { getL, titleMeta } from "@/lib/locale";

export function generateMetadata() {
  return titleMeta("Am uitat parola", "Forgot password");
}

export default async function Page() {
  const L = await getL();
  return (
    <div className="mx-auto max-w-md space-y-6">
      <div className="space-y-2">
        <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">{L("Am uitat parola", "Forgot password")}</h1>
        <p className="text-sm text-ink-600">
          {L("Scrie adresa de e-mail a contului și îți trimitem un link pentru o parolă nouă.", "Enter your account e-mail and we will send you a link to set a new password.")}
        </p>
      </div>
      <Card>
        <ActionForm action={requestPasswordReset}>
          <Field label="E-mail">
            <input name="email" type="email" required autoComplete="email" className={inputCls} />
          </Field>
          <Submit>{L("Trimite linkul", "Send the link")}</Submit>
        </ActionForm>
      </Card>
      <p className="text-sm text-ink-600">
        <Link href="/cont/autentificare" className="underline">{L("Înapoi la autentificare", "Back to log in")}</Link>
      </p>
    </div>
  );
}
