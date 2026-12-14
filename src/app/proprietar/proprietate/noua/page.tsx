import { requireUser } from "@/lib/auth";
import { ActionForm, Submit } from "@/components/form";
import { Field, inputCls } from "@/components/ui";
import { OwnerSteps, PublishShell } from "@/components/owner-steps";
import { latestIdentity } from "@/lib/owner";
import { submitProperty } from "@/app/actions/owner";
import { SECTORS } from "@/lib/text";

export const metadata = { title: "Adaugă o locuință" };

export default async function Page() {
  const user = await requireUser(["owner", "admin"]);
  const identity = await latestIdentity(user.id);
  return (
    <PublishShell
      title="Publică anunțul gratuit"
      intro="Documentele nu apar în anunț. Le folosim doar pentru verificare și le ștergem după decizie."
      steps={<OwnerSteps current={2} done={identity?.status === "approved" ? [1] : []} />}
      aside={
        <div className="space-y-3 rounded-2xl bg-gold-50 px-5 py-4 text-sm leading-relaxed text-gold-800">
          <p className="font-bold">De unde iei extrasul CF</p>
          <p>
            Ai nevoie de extrasul de carte funciară pentru informare, emis în ultimele 30 de zile. Ca proprietar îl
            descarci gratuit din{" "}
            <a href="https://myeterra.ancpi.ro" target="_blank" rel="noreferrer" className="font-bold underline">
              MyEterra (ANCPI)
            </a>
            .
          </p>
        </div>
      }
    >
      <ActionForm action={submitProperty} encType="multipart/form-data" className="space-y-5">
        <h2 className="text-[22px] font-bold">Ce vrei să publici?</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tip locuință">
            <select name="kind" className={inputCls} defaultValue="apartament">
              <option value="apartament">Apartament</option>
              <option value="casa">Casă</option>
            </select>
          </Field>
          <Field label="Sector">
            <select name="sector" className={inputCls} defaultValue="">
              <option value="" disabled>Alege</option>
              {SECTORS.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Adresa completă" hint="Nu o afișăm exact în anunț, doar zona.">
          <input name="address" required className={inputCls} placeholder="Str. Exemplu nr. 10, bl. A2, sc. 1, ap. 14" />
        </Field>

        <h2 className="border-t border-ink-200 pt-6 text-[22px] font-bold">Dovedește că ești proprietarul</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Numărul cărții funciare" hint="Ex.: 234567 sau 234567-C1-U12">
            <input name="cfNumber" required className={inputCls} />
          </Field>
          <Field label="UAT (opțional)" hint="Ex.: București Sector 3">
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
            <b className="text-base">Extras de carte funciară</b>
            <span className="block text-sm text-ink-600">PDF-ul descărcat din MyEterra, maxim 10 MB</span>
            <input name="extract" type="file" accept="application/pdf" required className="mt-2 block text-sm" />
          </span>
        </label>

        <fieldset className="space-y-2">
          <legend className="mb-1 text-[13px] font-bold text-ink-600">Mai sunt și alți proprietari?</legend>
          <label className="mr-5 text-sm"><input type="radio" name="isCoOwner" value="nu" defaultChecked className="accent-navy-700" /> Nu, sunt singurul proprietar</label>
          <label className="text-sm"><input type="radio" name="isCoOwner" value="da" className="accent-navy-700" /> Da, suntem mai mulți</label>
        </fieldset>
        <Field label="Numele celorlalți coproprietari (dacă e cazul)">
          <input name="coOwnerNames" className={inputCls} />
        </Field>
        <label className="flex items-start gap-2 text-sm text-ink-700">
          <input type="checkbox" name="coOwnersConsent" className="mt-1 accent-navy-700" />
          <span>Ceilalți coproprietari sunt de acord cu vânzarea sau închirierea (doar dacă există coproprietari).</span>
        </label>
        <label className="flex items-start gap-2 text-sm text-ink-700">
          <input type="checkbox" name="noAgencyContract" className="mt-1 accent-navy-700" />
          <span>Declar pe propria răspundere că nu am semnat contract de intermediere cu o agenție pentru această locuință.</span>
        </label>
        <div className="flex justify-end border-t border-ink-200 pt-5">
          <Submit>Trimite la verificare</Submit>
        </div>
      </ActionForm>
    </PublishShell>
  );
}
