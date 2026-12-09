import { requireUser } from "@/lib/auth";
import { ActionForm, Submit } from "@/components/form";
import { Card, Field, inputCls } from "@/components/ui";
import { submitIdentity } from "@/app/actions/owner";

export const metadata = { title: "Verificarea identității" };

export default async function Page() {
  const user = await requireUser(["owner", "admin"]);
  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Verificarea identității</h1>
        <p className="text-sm text-stone-600">
          Confirmăm că ești o persoană reală și că numele tău apare în cartea funciară. Pe platformă publică doar
          proprietari, niciodată agenți.
        </p>
      </div>
      <Card className="space-y-3 border-amber-200 bg-amber-50 text-sm text-amber-900">
        <p>
          În curând verificarea se face automat cu poza buletinului și un selfie video, printr-un furnizor specializat
          (datele rămân la el; noi primim doar rezultatul). Până atunci, un coleg confirmă manual numele tău.
        </p>
      </Card>
      <Card>
        <ActionForm action={submitIdentity}>
          <Field label="Numele exact ca în buletin" hint="Cu toate prenumele, în ordinea din act.">
            <input name="idName" defaultValue={user.fullName} required className={inputCls} />
          </Field>
          <label className="flex items-start gap-2 text-sm text-stone-700">
            <input type="checkbox" name="consent" className="mt-1" />
            <span>Sunt de acord cu verificarea identității mele în scopul publicării unui anunț ca proprietar.</span>
          </label>
          <Submit>Trimite</Submit>
        </ActionForm>
      </Card>
    </div>
  );
}
