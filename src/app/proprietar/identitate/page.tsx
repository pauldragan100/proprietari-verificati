import { requireUser } from "@/lib/auth";
import { ActionForm, Submit } from "@/components/form";
import { Field, inputCls } from "@/components/ui";
import { OwnerSteps, PublishShell } from "@/components/owner-steps";
import { submitIdentity } from "@/app/actions/owner";

export const metadata = { title: "Verificarea identității" };

export default async function Page() {
  const user = await requireUser(["owner", "admin"]);
  return (
    <PublishShell
      title="Publică anunțul gratuit"
      intro="Durează cam 10 minute. Anunțul primește insigna „Proprietar verificat”."
      steps={<OwnerSteps current={1} />}
      aside={
        <div className="rounded-2xl bg-gold-50 px-5 py-4 text-sm leading-relaxed text-gold-800">
          În curând verificarea se face automat, cu poza buletinului și un selfie video, printr-un furnizor specializat
          (datele rămân la el; noi primim doar rezultatul). Până atunci, un coleg confirmă manual numele tău.
        </div>
      }
    >
      <h2 className="mb-1.5 text-[22px] font-bold">Cine ești</h2>
      <p className="mb-5 text-ink-600">
        Confirmăm că ești o persoană reală și că numele tău apare în cartea funciară. Pe platformă publică doar
        proprietari, niciodată agenți.
      </p>
      <ActionForm action={submitIdentity}>
        <Field label="Numele exact ca în buletin" hint="Cu toate prenumele, în ordinea din act.">
          <input name="idName" defaultValue={user.fullName} required className={inputCls} />
        </Field>
        <label className="flex items-start gap-2 text-sm text-ink-700">
          <input type="checkbox" name="consent" className="mt-1 accent-navy-700" />
          <span>Sunt de acord cu verificarea identității mele în scopul publicării unui anunț ca proprietar.</span>
        </label>
        <div className="flex justify-end border-t border-ink-200 pt-5">
          <Submit>Continuă</Submit>
        </div>
      </ActionForm>
    </PublishShell>
  );
}
