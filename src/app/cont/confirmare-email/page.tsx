import Link from "next/link";
import { Card, btnCls } from "@/components/ui";
import { confirmEmailToken } from "@/lib/email-verify";
import { getL, titleMeta } from "@/lib/locale";

export function generateMetadata() {
  return titleMeta("Confirmarea e-mailului", "E-mail confirmation");
}

export default async function Page({ searchParams }: PageProps<"/cont/confirmare-email">) {
  const { token } = await searchParams;
  const L = await getL();
  const ok = typeof token === "string" && token.length > 20 && (await confirmEmailToken(token));
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">{L("Confirmarea e-mailului", "E-mail confirmation")}</h1>
      <Card>
        <p role={ok ? "status" : "alert"}>
          {ok
            ? L("Mulțumim! Adresa ta de e-mail e confirmată.", "Thank you! Your e-mail address is confirmed.")
            : L("Linkul a expirat sau a fost deja folosit. Cere unul nou din pagina Contul meu.", "This link has expired or was already used. Ask for a new one on the My account page.")}
        </p>
        <Link href="/cont" className={btnCls("primary", "mt-4")}>{L("Contul meu", "My account")}</Link>
      </Card>
    </div>
  );
}
