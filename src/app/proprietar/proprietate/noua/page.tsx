import { requireUser } from "@/lib/auth";
import { ActionForm, Submit } from "@/components/form";
import { Field, inputCls } from "@/components/ui";
import { OwnerSteps, PublishShell } from "@/components/owner-steps";
import { latestIdentity } from "@/lib/owner";
import { submitProperty } from "@/app/actions/owner";
import { LocationFormFields } from "@/components/location-fields";
import { getL, titleMeta } from "@/lib/locale";

export function generateMetadata() {
  return titleMeta("Adaugă o locuință", "Add a home");
}

export default async function Page() {
  const user = await requireUser(["owner", "admin"]);
  const identity = await latestIdentity(user.id);
  const L = await getL();
  return (
    <PublishShell
      title={L("Publică anunțul gratuit", "Publish your listing for free")}
      intro={L(
        "Documentele nu apar în anunț. Le folosim doar pentru verificare și le ștergem după decizie.",
        "Documents never appear in the listing. We use them only for the check and delete them after the decision.",
      )}
      steps={<OwnerSteps current={2} done={identity?.status === "approved" ? [1] : []} />}
      aside={
        <div className="space-y-3 rounded-2xl bg-gold-50 px-5 py-4 text-sm leading-relaxed text-gold-800">
          <p className="font-bold">{L("De unde iei extrasul CF", "Where to get the land register extract")}</p>
          <p>
            {L(
              "Ai nevoie de extrasul de carte funciară pentru informare, emis în ultimele 30 de zile. Ca proprietar îl descarci gratuit din",
              "You need an informative land register extract (extras de carte funciară) issued in the last 30 days. As the owner you can download it for free from",
            )}{" "}
            <a href="https://myeterra.ancpi.ro" target="_blank" rel="noreferrer" className="font-bold underline">
              MyEterra (ANCPI)
            </a>
            .
          </p>
        </div>
      }
    >
      <ActionForm action={submitProperty} encType="multipart/form-data" className="space-y-5">
        <h2 className="text-[22px] font-bold">{L("Ce vrei să publici?", "What are you publishing?")}</h2>
        <Field label={L("Tip locuință", "Type of home")}>
          <select name="kind" className={inputCls} defaultValue="apartament">
            <option value="apartament">{L("Apartament", "Flat")}</option>
            <option value="casa">{L("Casă", "House")}</option>
          </select>
        </Field>
        <LocationFormFields />
        <Field label={L("Adresa completă", "Full address")} hint={L("Nu o afișăm exact în anunț, doar zona.", "We never show it in the listing, only the area.")}>
          <input name="address" required className={inputCls} placeholder={L("Str. Exemplu nr. 10, bl. A2, sc. 1, ap. 14", "Str. Exemplu 10, block A2, entrance 1, flat 14")} />
        </Field>

        <h2 className="border-t border-ink-200 pt-6 text-[22px] font-bold">{L("Dovedește că ești proprietarul", "Prove that you are the owner")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={L("Numărul cărții funciare", "Land register number")} hint={L("Ex.: 234567 sau 234567-C1-U12", "E.g. 234567 or 234567-C1-U12")}>
            <input name="cfNumber" required className={inputCls} />
          </Field>
          <Field label={L("UAT (opțional)", "Administrative unit, UAT (optional)")} hint={L("Ex.: Cluj-Napoca sau București Sector 3", "E.g. Cluj-Napoca or București Sector 3")}>
            <input name="cfUat" className={inputCls} />
          </Field>
        </div>
        <label className="flex cursor-pointer items-center gap-3.5 rounded-2xl border-2 border-dashed border-ink-300 bg-white p-5 hover:border-navy-700">
          <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl bg-gold-100 text-navy-700">
            <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M6 3h9l4 4v14H6z" />
              <path d="M14 3v5h5M9 13h7M9 17h5" />
            </svg>
          </span>
          <span className="flex-1">
            <b className="text-base">{L("Extras de carte funciară", "Land register extract")}</b>
            <span className="block text-sm text-ink-600">{L("PDF-ul descărcat din MyEterra, maxim 10 MB", "The PDF downloaded from MyEterra, 10 MB max")}</span>
            <input name="extract" type="file" accept="application/pdf" required className="mt-2 block text-sm" />
          </span>
        </label>

        <fieldset className="space-y-2">
          <legend className="mb-1 text-[13px] font-bold text-ink-600">{L("Mai sunt și alți proprietari?", "Are there other owners?")}</legend>
          <label className="mr-5 text-sm"><input type="radio" name="isCoOwner" value="nu" defaultChecked className="accent-navy-700" /> {L("Nu, sunt singurul proprietar", "No, I am the only owner")}</label>
          <label className="text-sm"><input type="radio" name="isCoOwner" value="da" className="accent-navy-700" /> {L("Da, suntem mai mulți", "Yes, there are several of us")}</label>
        </fieldset>
        <Field label={L("Numele celorlalți coproprietari (dacă e cazul)", "Names of the other co-owners (if any)")}>
          <input name="coOwnerNames" className={inputCls} />
        </Field>
        <label className="flex items-start gap-2 text-sm text-ink-700">
          <input type="checkbox" name="coOwnersConsent" className="mt-1 accent-navy-700" />
          <span>{L("Ceilalți coproprietari sunt de acord cu vânzarea sau închirierea (doar dacă există coproprietari).", "The other co-owners agree to the sale or rental (only if there are co-owners).")}</span>
        </label>
        <label className="flex items-start gap-2 text-sm text-ink-700">
          <input type="checkbox" name="noAgencyContract" className="mt-1 accent-navy-700" />
          <span>{L("Declar pe propria răspundere că nu am semnat contract de intermediere cu o agenție pentru această locuință.", "I declare on my own responsibility that I have not signed an agency contract for this home.")}</span>
        </label>
        <div className="flex justify-end border-t border-ink-200 pt-5">
          <Submit>{L("Trimite la verificare", "Send for verification")}</Submit>
        </div>
      </ActionForm>
    </PublishShell>
  );
}
