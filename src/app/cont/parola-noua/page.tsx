import { ActionForm, Submit } from "@/components/form";
import { Card, Field, inputCls } from "@/components/ui";
import { resetPassword } from "@/app/actions/password";
import { getL, titleMeta } from "@/lib/locale";

export function generateMetadata() {
  return titleMeta("Parolă nouă", "New password");
}

export default async function Page({ searchParams }: PageProps<"/cont/parola-noua">) {
  const { token } = await searchParams;
  const L = await getL();
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">{L("Alege o parolă nouă", "Choose a new password")}</h1>
      <Card>
        <ActionForm action={resetPassword}>
          <input type="hidden" name="token" value={typeof token === "string" ? token : ""} />
          <Field label={L("Parola nouă", "New password")} hint={L("Minim 10 caractere.", "At least 10 characters.")}>
            <input name="password" type="password" required minLength={10} autoComplete="new-password" className={inputCls} />
          </Field>
          <Submit>{L("Salvează și intră în cont", "Save and log in")}</Submit>
        </ActionForm>
      </Card>
    </div>
  );
}
