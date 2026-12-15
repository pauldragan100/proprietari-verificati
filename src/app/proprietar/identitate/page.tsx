import { requireUser } from "@/lib/auth";
import { ActionForm, Submit } from "@/components/form";
import { Field, inputCls } from "@/components/ui";
import { OwnerSteps, PublishShell } from "@/components/owner-steps";
import { submitIdentity } from "@/app/actions/owner";
import { getL, titleMeta } from "@/lib/locale";

export function generateMetadata() {
  return titleMeta("Verificarea identității", "Identity check");
}

export default async function Page() {
  const user = await requireUser(["owner", "admin"]);
  const L = await getL();
  return (
    <PublishShell
      title={L("Publică anunțul gratuit", "Publish your listing for free")}
      intro={L("Durează cam 10 minute. Anunțul primește insigna „Proprietar verificat”.", "It takes about 10 minutes. Your listing gets the “Verified owner” badge.")}
      steps={<OwnerSteps current={1} />}
      aside={
        <div className="rounded-2xl bg-gold-50 px-5 py-4 text-sm leading-relaxed text-gold-800">
          {L(
            "Un coleg te sună pe video (WhatsApp sau Google Meet) și îți vede actul de identitate în mână, plus o factură de utilități pe numele tău pentru locuință. Nu facem capturi și nu notăm CNP-ul sau seria. Durează 3–5 minute.",
            "A colleague calls you on video (WhatsApp or Google Meet) and sees your ID in your hand, plus a utility bill in your name for the home. We take no screenshots and do not note your ID number. It takes 3–5 minutes.",
          )}
        </div>
      }
    >
      <h2 className="mb-1.5 text-[22px] font-bold">{L("Cine ești", "Who you are")}</h2>
      <p className="mb-5 text-ink-600">
        {L(
          "Confirmăm că ești o persoană reală și că numele tău apare în cartea funciară. Pe platformă publică doar proprietari, niciodată agenți.",
          "We confirm that you are a real person and that your name appears in the land register. Only owners publish here, never agents.",
        )}
      </p>
      <ActionForm action={submitIdentity}>
        <Field label={L("Numele exact ca în buletin", "Your name exactly as on your ID")} hint={L("Cu toate prenumele, în ordinea din act.", "With all first names, in the order on the document.")}>
          <input name="idName" defaultValue={user.fullName} required className={inputCls} />
        </Field>
        <Field label={L("Când te putem suna pentru apelul video?", "When can we call you for the video call?")} hint={L("Ex. „în zilele lucrătoare după 18:00”. Te sunăm la numărul din cont.", "E.g. “weekdays after 6 pm”. We call the number on your account.")}>
          <input name="callPref" maxLength={200} required className={inputCls} />
        </Field>
        <label className="flex items-start gap-2 text-sm text-ink-700">
          <input type="checkbox" name="consent" className="mt-1 accent-navy-700" />
          <span>{L("Sunt de acord cu verificarea identității mele în scopul publicării unui anunț ca proprietar.", "I agree to have my identity checked so I can publish a listing as an owner.")}</span>
        </label>
        <div className="flex justify-end border-t border-ink-200 pt-5">
          <Submit>{L("Continuă", "Continue")}</Submit>
        </div>
      </ActionForm>
    </PublishShell>
  );
}
