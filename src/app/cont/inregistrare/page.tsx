import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Card, Field, inputCls } from "@/components/ui";
import { register } from "@/app/actions/auth";
import { getL, titleMeta } from "@/lib/locale";

export function generateMetadata() {
  return titleMeta("Cont nou", "New account");
}

export default async function Page({ searchParams }: PageProps<"/cont/inregistrare">) {
  const { rol, next } = await searchParams;
  const nextPath = typeof next === "string" ? next : "";
  const keep = nextPath ? `&next=${encodeURIComponent(nextPath)}` : "";
  const role = rol === "buyer" ? "buyer" : "owner";
  const L = await getL();
  return (
    <div className="mx-auto max-w-md space-y-6">
      <div className="space-y-2">
        <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">
          {role === "owner" ? L("Vinde direct, ca proprietar verificat", "Sell or let directly, as a verified owner") : L("Cont de cumpărător", "Buyer or tenant account")}
        </h1>
        <p className="text-sm text-ink-600">
          {role === "owner"
            ? L(
                "După cont îți confirmăm identitatea și proprietatea (extrasul de carte funciară din MyEterra, gratuit pentru proprietar). Durează circa 10 minute.",
                "After you sign up we confirm your identity and ownership (the land register extract from MyEterra, free for owners). It takes about 10 minutes.",
              )
            : L(
                "Cu un cont de cumpărător le poți scrie proprietarilor prin mesageria platformei. Telefonul tău nu e afișat nimănui.",
                "With a buyer account you can message owners through the platform. Your phone number is never shown to anyone.",
              )}
        </p>
        <div className="flex gap-2 text-sm">
          <Link
            href={`?rol=owner${keep}`}
            className={`rounded-full px-4 py-2 font-semibold no-underline ${role === "owner" ? "bg-navy-700 text-white" : "bg-ink-100 text-ink-700"}`}
          >
            {L("Sunt proprietar", "I am an owner")}
          </Link>
          <Link
            href={`?rol=buyer${keep}`}
            className={`rounded-full px-4 py-2 font-semibold no-underline ${role === "buyer" ? "bg-navy-700 text-white" : "bg-ink-100 text-ink-700"}`}
          >
            {L("Caut o locuință", "I am looking for a home")}
          </Link>
        </div>
      </div>
      <Card>
        <ActionForm action={register}>
          <input type="hidden" name="role" value={role} />
          <input type="hidden" name="next" value={nextPath} />
          <Field label={L("Nume complet", "Full name")} hint={role === "owner" ? L("Exact ca în buletin.", "Exactly as on your ID.") : undefined}>
            <input name="fullName" required autoComplete="name" className={inputCls} />
          </Field>
          <Field label="E-mail">
            <input name="email" type="email" required autoComplete="email" className={inputCls} />
          </Field>
          <Field label={L("Telefon mobil", "Mobile phone")} hint={L("Nu e afișat public. Un număr poate avea un singur cont.", "It is never shown publicly. One number can have only one account.")}>
            <input name="phone" type="tel" required placeholder="07xxxxxxxx" autoComplete="tel" className={inputCls} />
          </Field>
          <Field label={L("Parolă", "Password")} hint={L("Minim 10 caractere.", "At least 10 characters.")}>
            <input name="password" type="password" required minLength={10} autoComplete="new-password" className={inputCls} />
          </Field>
          <label className="flex items-start gap-2 text-sm text-ink-700">
            <input type="checkbox" name="terms" className="mt-1" />
            <span>
              {L("Accept", "I accept the")} <Link href="/termeni" className="underline">{L("termenii", "terms")}</Link>{" "}
              {L("și am citit", "and have read the")}{" "}
              <Link href="/confidentialitate" className="underline">{L("politica de confidențialitate", "privacy policy")}</Link>.
              {role === "owner" &&
                ` ${L("Declar că nu sunt agent imobiliar și nu public în numele altcuiva.", "I declare that I am not an estate agent and do not publish on behalf of someone else.")}`}
            </span>
          </label>
          <Submit>{L("Creează contul", "Create account")}</Submit>
        </ActionForm>
      </Card>
      <p className="text-sm text-ink-600">
        {L("Ai deja cont?", "Already have an account?")}{" "}
        <Link href={nextPath ? `/cont/autentificare?next=${encodeURIComponent(nextPath)}` : "/cont/autentificare"} className="underline">{L("Intră în cont", "Log in")}</Link>
      </p>
    </div>
  );
}
