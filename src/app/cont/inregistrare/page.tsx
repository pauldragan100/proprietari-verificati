import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Card, Field, inputCls } from "@/components/ui";
import { register } from "@/app/actions/auth";

export const metadata = { title: "Cont nou" };

export default async function Page({ searchParams }: PageProps<"/cont/inregistrare">) {
  const { rol } = await searchParams;
  const role = rol === "buyer" ? "buyer" : "owner";
  return (
    <div className="mx-auto max-w-md space-y-6">
      <div className="space-y-2">
        <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">
          {role === "owner" ? "Vinde direct, ca proprietar verificat" : "Cont de cumpărător"}
        </h1>
        <p className="text-sm text-ink-600">
          {role === "owner"
            ? "După cont îți confirmăm identitatea și proprietatea (extrasul de carte funciară din MyEterra, gratuit pentru proprietar). Durează circa 10 minute."
            : "Cu un cont de cumpărător le poți scrie proprietarilor prin mesageria platformei. Telefonul tău nu e afișat nimănui."}
        </p>
        <div className="flex gap-2 text-sm">
          <Link
            href="?rol=owner"
            className={`rounded-full px-4 py-2 font-semibold no-underline ${role === "owner" ? "bg-navy-700 text-white" : "bg-ink-100 text-ink-700"}`}
          >
            Sunt proprietar
          </Link>
          <Link
            href="?rol=buyer"
            className={`rounded-full px-4 py-2 font-semibold no-underline ${role === "buyer" ? "bg-navy-700 text-white" : "bg-ink-100 text-ink-700"}`}
          >
            Caut o locuință
          </Link>
        </div>
      </div>
      <Card>
        <ActionForm action={register}>
          <input type="hidden" name="role" value={role} />
          <Field label="Nume complet" hint={role === "owner" ? "Exact ca în buletin." : undefined}>
            <input name="fullName" required autoComplete="name" className={inputCls} />
          </Field>
          <Field label="E-mail">
            <input name="email" type="email" required autoComplete="email" className={inputCls} />
          </Field>
          <Field label="Telefon mobil" hint="Îl confirmăm prin SMS. Nu e afișat public.">
            <input name="phone" type="tel" required placeholder="07xxxxxxxx" autoComplete="tel" className={inputCls} />
          </Field>
          <Field label="Parolă" hint="Minim 10 caractere.">
            <input name="password" type="password" required minLength={10} autoComplete="new-password" className={inputCls} />
          </Field>
          <label className="flex items-start gap-2 text-sm text-ink-700">
            <input type="checkbox" name="terms" className="mt-1" />
            <span>
              Accept <Link href="/termeni" className="underline">termenii</Link> și am citit{" "}
              <Link href="/confidentialitate" className="underline">politica de confidențialitate</Link>.
              {role === "owner" && " Declar că nu sunt agent imobiliar și nu public în numele altcuiva."}
            </span>
          </label>
          <Submit>Creează contul</Submit>
        </ActionForm>
      </Card>
      <p className="text-sm text-ink-600">
        Ai deja cont? <Link href="/cont/autentificare" className="underline">Intră în cont</Link>
      </p>
    </div>
  );
}
