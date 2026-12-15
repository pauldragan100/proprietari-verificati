import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { latestIdentity } from "@/lib/owner";
import { stagedByToken, stagedPhotos } from "@/lib/staged";
import { getLocale, titleMeta } from "@/lib/locale";
import { makeL } from "@/lib/i18n";
import { formatPrice } from "@/lib/text";
import { placeText } from "@/lib/ro-geo";
import { ActionForm, Submit } from "@/components/form";
import { btnCls, Card, Field, inputCls } from "@/components/ui";
import { claimStaged } from "@/app/actions/staged";

export function generateMetadata() {
  return titleMeta("Anunțul tău pregătit de echipă", "Your listing prepared by our team");
}

export default async function Page({ params }: PageProps<"/revendica/[token]">) {
  const { token } = await params;
  const L = makeL(await getLocale());
  const locale = await getLocale();
  const s = await stagedByToken(token);
  if (!s) {
    return (
      <Card className="mx-auto max-w-xl space-y-2">
        <h1 className="text-2xl font-extrabold">{L("Linkul nu mai e valabil", "This link is no longer valid")}</h1>
        <p className="text-ink-600">
          {L(
            "Poate a fost folosit deja sau echipa a generat unul nou. Dacă anunțul e deja în contul tău, îl găsești în pagina ta de proprietar.",
            "It may have been used already, or the team generated a new one. If the listing is already in your account, you will find it on your owner page.",
          )}
        </p>
        <Link href="/proprietar" className="underline">{L("Contul meu", "My account")}</Link>
      </Card>
    );
  }
  const user = await getCurrentUser();
  const here = `/revendica/${token}`;
  const photos = s.listingId
    ? (await sql<{ id: string }[]>`select id from listing_photos where listing_id = ${s.listingId} order by position limit 12`).map((p) => `/api/foto/${p.id}?m=1`)
    : (await stagedPhotos(s.id)).map((p) => `/api/foto-pregatita/${p.id}?m=1&t=${token}`);
  const [live] = s.listingId ? await sql<{ status: string }[]>`select status from listings where id = ${s.listingId}` : [];
  const identity = user ? await latestIdentity(user.id) : null;
  const needIdentity = identity?.status !== "approved" && identity?.status !== "pending";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">
          {s.ownerName ? `${L("Bună ziua", "Hello")}, ${s.ownerName.split(/\s+/)[0]}!` : L("Bună ziua!", "Hello!")}{" "}
          {L("Anunțul tău e pregătit", "Your listing is ready")}
        </h1>
        <p className="text-ink-600">
          {live?.status === "published"
            ? L(
                "Cum am vorbit, l-am publicat deja cu eticheta „în curs de verificare”. Preia-l în contul tău și confirmă că ești proprietarul: atunci primește insigna „Proprietar verificat”, iar mesajele cumpărătorilor vin direct la tine.",
                "As agreed, we have already published it marked “being verified”. Move it to your account and confirm that you own the home: it then gets the “Verified owner” badge and buyers' messages come straight to you.",
              )
            : L(
                "Cum am vorbit, am pregătit anunțul. Preia-l în contul tău și confirmă că ești proprietarul; după verificare îl publicăm.",
                "As agreed, we have prepared your listing. Move it to your account and confirm that you own the home; we publish it after the check.",
              )}
        </p>
      </div>

      <Card className="space-y-3">
        <p className="text-xl font-extrabold">{s.priceEur ? formatPrice(s.priceEur, s.mode, locale) : ""}</p>
        <p className="text-lg font-semibold">{s.title}</p>
        <p className="text-sm text-ink-600">
          {[s.rooms ? L(`${s.rooms} camere`, `${s.rooms} rooms`) : null, s.areaM2 ? `${Number(s.areaM2)} m²` : null, s.floor ? `${L("etaj", "floor")} ${s.floor}` : null, s.county ? placeText({ county: s.county, locality: s.locality, sector: s.sector }, locale) : null]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {photos.length > 0 && (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {photos.map((src) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={src} src={src} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />
            ))}
          </div>
        )}
        <p className="whitespace-pre-line text-sm text-ink-700">{s.description}</p>
        <p className="text-xs text-ink-500">{L("Poți modifica textul, prețul și pozele oricând din contul tău, după preluare.", "You can change the text, price and photos at any time from your account after taking it over.")}</p>
      </Card>

      {!user ? (
        <Card className="space-y-3">
          <h2 className="text-lg font-semibold">{L("Pasul 1: contul tău", "Step 1: your account")}</h2>
          <p className="text-sm text-ink-600">{L("Creează un cont de proprietar (2 minute) sau intră în cel pe care îl ai. Revii automat aici.", "Create an owner account (2 minutes) or log in to yours. You come back here automatically.")}</p>
          <div className="flex flex-wrap gap-2">
            <Link href={`/cont/inregistrare?rol=owner&next=${encodeURIComponent(here)}`} className={btnCls("primary")}>{L("Creează cont", "Create account")}</Link>
            <Link href={`/cont/autentificare?next=${encodeURIComponent(here)}`} className={btnCls("ghost")}>{L("Am deja cont", "I already have an account")}</Link>
          </div>
        </Card>
      ) : user.role !== "owner" ? (
        <Card className="text-sm">
          {L(
            "Ești conectat cu un cont care nu e de proprietar. Ieși din cont și creează un cont de proprietar pentru a prelua anunțul.",
            "You are logged in with an account that is not an owner account. Log out and create an owner account to take over the listing.",
          )}
        </Card>
      ) : (
        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">{L("Confirmă că ești proprietarul", "Confirm that you own the home")}</h2>
          <ActionForm action={claimStaged} encType="multipart/form-data" className="space-y-4">
            <input type="hidden" name="token" value={token} />
            {needIdentity && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={L("Numele tău, exact ca în buletin", "Your name, exactly as on your ID")}>
                  <input name="idName" required defaultValue={user.fullName} className={inputCls} />
                </Field>
                <Field label={L("Când te putem suna (apel video scurt)", "When can we call you (short video call)")}>
                  <input name="callPref" className={inputCls} placeholder={L("ex. zilnic după 18", "e.g. daily after 6 pm")} />
                </Field>
                <label className="flex items-start gap-2 text-sm text-ink-700 sm:col-span-2">
                  <input type="checkbox" name="idConsent" className="mt-1 accent-navy-700" />
                  <span>{L("Sunt de acord să-mi verificați identitatea printr-un apel video în care arăt actul de identitate.", "I agree to have my identity checked in a video call where I show my ID.")}</span>
                </label>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={L("Numărul cărții funciare", "Land register number")} hint={L("Ex.: 234567 sau 234567-C1-U12", "E.g. 234567 or 234567-C1-U12")}>
                <input name="cfNumber" required defaultValue={s.cfNumber ?? ""} className={inputCls} />
              </Field>
              <Field
                label={L("Extras de carte funciară (PDF)", "Land register extract (PDF)")}
                hint={s.hasExtract
                  ? L("Echipa l-a atașat deja; încarcă altul doar dacă vrei să-l înlocuiești.", "The team has already attached it; upload another only to replace it.")
                  : L("Îl descarci gratuit, ca proprietar, din MyEterra (ANCPI). Emis în ultimele 30 de zile.", "Download it for free, as the owner, from MyEterra (ANCPI). Issued in the last 30 days.")}
              >
                <input name="extract" type="file" accept="application/pdf" required={!s.hasExtract} className="block text-sm" />
              </Field>
            </div>
            {!s.hasExtract && (
              <p className="text-sm">
                <a href="https://myeterra.ancpi.ro" target="_blank" rel="noreferrer" className="font-bold underline">MyEterra (ANCPI)</a>
              </p>
            )}
            <fieldset className="space-y-2">
              <legend className="mb-1 text-[13px] font-bold text-ink-600">{L("Mai sunt și alți proprietari?", "Are there other owners?")}</legend>
              <label className="mr-5 text-sm"><input type="radio" name="isCoOwner" value="nu" defaultChecked className="accent-navy-700" /> {L("Nu", "No")}</label>
              <label className="text-sm"><input type="radio" name="isCoOwner" value="da" className="accent-navy-700" /> {L("Da", "Yes")}</label>
            </fieldset>
            <Field label={L("Numele celorlalți coproprietari (dacă e cazul)", "Names of the other co-owners (if any)")}>
              <input name="coOwnerNames" className={inputCls} />
            </Field>
            <label className="flex items-start gap-2 text-sm text-ink-700">
              <input type="checkbox" name="coOwnersConsent" className="mt-1 accent-navy-700" />
              <span>{L("Ceilalți coproprietari sunt de acord (doar dacă există).", "The other co-owners agree (only if there are any).")}</span>
            </label>
            <label className="flex items-start gap-2 text-sm text-ink-700">
              <input type="checkbox" name="noAgencyContract" className="mt-1 accent-navy-700" />
              <span>{L("Declar pe propria răspundere că nu am semnat contract de intermediere cu o agenție pentru această locuință.", "I declare on my own responsibility that I have not signed an agency contract for this home.")}</span>
            </label>
            <label className="flex items-start gap-2 text-sm text-ink-700">
              <input type="checkbox" name="confirmOwner" className="mt-1 accent-navy-700" />
              <span>{L("Sunt proprietarul acestei locuințe, am cerut echipei să pregătească anunțul și sunt de acord cu textul, prețul și pozele de mai sus.", "I own this home, I asked the team to prepare the listing and I agree with the text, price and photos above.")}</span>
            </label>
            <Submit>{L("Preia anunțul în contul meu", "Take over the listing")}</Submit>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
