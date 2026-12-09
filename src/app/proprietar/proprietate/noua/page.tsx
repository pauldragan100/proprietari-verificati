import { requireUser } from "@/lib/auth";
import { ActionForm, Submit } from "@/components/form";
import { Card, Field, inputCls } from "@/components/ui";
import { submitProperty } from "@/app/actions/owner";
import { SECTORS } from "@/lib/text";

export const metadata = { title: "Adaugă o locuință" };

export default async function Page() {
  await requireUser(["owner", "admin"]);
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Adaugă locuința și dovada proprietății</h1>
        <p className="text-sm text-stone-600">
          Ai nevoie de extrasul de carte funciară pentru informare, emis în ultimele 30 de zile. Ca proprietar îl
          descarci gratuit din{" "}
          <a href="https://myeterra.ancpi.ro" target="_blank" rel="noreferrer" className="underline">
            MyEterra (ANCPI)
          </a>
          . Nu publicăm extrasul: îl folosim doar pentru verificare și îl ștergem după decizie.
        </p>
      </div>
      <Card>
        <ActionForm action={submitProperty} encType="multipart/form-data">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tip">
              <select name="kind" className={inputCls} defaultValue="apartament">
                <option value="apartament">Apartament</option>
                <option value="casa">Casă</option>
              </select>
            </Field>
            <Field label="Zona">
              <select name="sector" className={inputCls} defaultValue="">
                <option value="" disabled>Alege</option>
                {SECTORS.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Adresa completă" hint="Nu o afișăm exact în anunț, doar zona.">
            <input name="address" required className={inputCls} placeholder="Str. Exemplu nr. 10, bl. A2, sc. 1, ap. 14" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Numărul cărții funciare" hint="Ex.: 234567 sau 234567-C1-U12">
              <input name="cfNumber" required className={inputCls} />
            </Field>
            <Field label="UAT (opțional)" hint="Ex.: București Sector 3">
              <input name="cfUat" className={inputCls} />
            </Field>
          </div>
          <Field label="Extrasul de carte funciară (PDF din MyEterra)">
            <input name="extract" type="file" accept="application/pdf" required className="block text-sm" />
          </Field>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Mai sunt și alți proprietari?</legend>
            <label className="mr-4 text-sm"><input type="radio" name="isCoOwner" value="nu" defaultChecked /> Nu, sunt singurul proprietar</label>
            <label className="text-sm"><input type="radio" name="isCoOwner" value="da" /> Da, suntem mai mulți</label>
          </fieldset>
          <Field label="Numele celorlalți coproprietari (dacă e cazul)">
            <input name="coOwnerNames" className={inputCls} />
          </Field>
          <label className="flex items-start gap-2 text-sm text-stone-700">
            <input type="checkbox" name="coOwnersConsent" className="mt-1" />
            <span>Ceilalți coproprietari sunt de acord cu vânzarea (doar dacă există coproprietari).</span>
          </label>
          <label className="flex items-start gap-2 text-sm text-stone-700">
            <input type="checkbox" name="noAgencyContract" className="mt-1" />
            <span>Declar pe propria răspundere că nu am semnat contract de intermediere cu o agenție pentru această locuință.</span>
          </label>
          <Submit>Trimite la verificare</Submit>
        </ActionForm>
      </Card>
    </div>
  );
}
