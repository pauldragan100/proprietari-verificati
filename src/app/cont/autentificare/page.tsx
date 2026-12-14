import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Card, Field, inputCls } from "@/components/ui";
import { login } from "@/app/actions/auth";
import { getL, titleMeta } from "@/lib/locale";

export function generateMetadata() {
  return titleMeta("Intră în cont", "Log in");
}

export default async function Page({ searchParams }: PageProps<"/cont/autentificare">) {
  const { next } = await searchParams;
  const L = await getL();
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">{L("Intră în cont", "Log in")}</h1>
      <Card>
        <ActionForm action={login}>
          <input type="hidden" name="next" value={typeof next === "string" ? next : ""} />
          <Field label="E-mail">
            <input name="email" type="email" required autoComplete="email" className={inputCls} />
          </Field>
          <Field label={L("Parolă", "Password")}>
            <input name="password" type="password" required autoComplete="current-password" className={inputCls} />
          </Field>
          <p className="text-sm">
            <Link href="/cont/parola-uitata" className="text-navy-700 underline">{L("Am uitat parola", "Forgot password?")}</Link>
          </p>
          <Submit>{L("Intră", "Log in")}</Submit>
        </ActionForm>
      </Card>
      <p className="text-sm text-ink-600">
        {L("Nu ai cont?", "No account?")}{" "}
        <Link href="/cont/inregistrare?rol=owner" className="underline">{L("Creează unul", "Create one")}</Link>
      </p>
    </div>
  );
}
