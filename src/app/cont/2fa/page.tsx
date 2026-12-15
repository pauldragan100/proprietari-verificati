import QRCode from "qrcode";
import { requireUser } from "@/lib/auth";
import { ActionForm, Submit } from "@/components/form";
import { Card, Field, inputCls } from "@/components/ui";
import { enableTwoFactor } from "@/app/actions/auth";
import { newTotpSecret, otpauthUri } from "@/lib/totp";
import { getL, titleMeta } from "@/lib/locale";

export function generateMetadata() {
  return titleMeta("Autentificare în doi pași", "Two-step login");
}

/** Activarea 2FA (obligatorie pentru administratori, opțională pentru ceilalți). */
export default async function Page() {
  const user = await requireUser();
  const L = await getL();
  if (user.totpEnabled)
    return (
      <div className="mx-auto max-w-md space-y-4">
        <h1 className="text-[28px] font-extrabold">{L("Autentificare în doi pași", "Two-step login")}</h1>
        <Card>
          <p>{L("Este activă pe contul tău. La fiecare intrare îți cerem codul din aplicație.", "It is on for your account. We ask for the code from your app at every login.")}</p>
        </Card>
      </div>
    );
  const secret = newTotpSecret();
  const uri = otpauthUri(secret, user.email);
  const svg = await QRCode.toString(uri, { type: "svg", margin: 1, width: 200 });
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">{L("Autentificare în doi pași", "Two-step login")}</h1>
      {user.role === "admin" && (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {L("Pentru administrare, 2FA e obligatoriu. Activează-l ca să intri în panoul de revizuire.", "2FA is required for administrators. Turn it on to open the review panel.")}
        </p>
      )}
      <Card>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>{L("Instalează o aplicație de autentificare (Google Authenticator, Microsoft Authenticator, 1Password etc.).", "Install an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password etc.).")}</li>
          <li>{L("Scanează codul QR sau introdu cheia manual.", "Scan the QR code or enter the key by hand.")}</li>
          <li>{L("Scrie mai jos codul de 6 cifre afișat de aplicație.", "Type the 6-digit code shown by the app below.")}</li>
        </ol>
        <div className="my-4 flex justify-center" role="img" aria-label={L("Cod QR pentru aplicația de autentificare", "QR code for the authenticator app")} dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="break-all text-center font-mono text-sm">{secret.match(/.{1,4}/g)?.join(" ")}</p>
        <ActionForm action={enableTwoFactor} className="mt-4 space-y-4">
          <input type="hidden" name="secret" value={secret} />
          <Field label={L("Codul din aplicație", "Code from the app")}>
            <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required className={inputCls} />
          </Field>
          <Submit>{L("Activează", "Turn on")}</Submit>
        </ActionForm>
      </Card>
    </div>
  );
}
