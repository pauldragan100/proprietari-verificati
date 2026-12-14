import { requireUser } from "@/lib/auth";
import { ActionForm, Submit } from "@/components/form";
import { Card, Field, inputCls } from "@/components/ui";
import { changePassword } from "@/app/actions/password";
import { getL, titleMeta } from "@/lib/locale";

export function generateMetadata() {
  return titleMeta("Schimbă parola", "Change password");
}

export default async function Page() {
  await requireUser();
  const L = await getL();
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">{L("Schimbă parola", "Change password")}</h1>
      <Card>
        <ActionForm action={changePassword} resetOnOk>
          <Field label={L("Parola actuală", "Current password")}>
            <input name="current" type="password" required autoComplete="current-password" className={inputCls} />
          </Field>
          <Field label={L("Parola nouă", "New password")} hint={L("Minim 10 caractere.", "At least 10 characters.")}>
            <input name="password" type="password" required minLength={10} autoComplete="new-password" className={inputCls} />
          </Field>
          <Submit>{L("Schimbă parola", "Change password")}</Submit>
        </ActionForm>
      </Card>
    </div>
  );
}
