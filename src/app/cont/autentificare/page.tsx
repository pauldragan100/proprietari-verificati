import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Card, Field, inputCls } from "@/components/ui";
import { login } from "@/app/actions/auth";

export const metadata = { title: "Intră în cont" };

export default async function Page({ searchParams }: PageProps<"/cont/autentificare">) {
  const { next } = await searchParams;
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="text-2xl font-semibold">Intră în cont</h1>
      <Card>
        <ActionForm action={login}>
          <input type="hidden" name="next" value={typeof next === "string" ? next : ""} />
          <Field label="E-mail">
            <input name="email" type="email" required autoComplete="email" className={inputCls} />
          </Field>
          <Field label="Parolă">
            <input name="password" type="password" required autoComplete="current-password" className={inputCls} />
          </Field>
          <Submit>Intră</Submit>
        </ActionForm>
      </Card>
      <p className="text-sm text-stone-600">
        Nu ai cont? <Link href="/cont/inregistrare?rol=owner" className="underline">Creează unul</Link>
      </p>
    </div>
  );
}
