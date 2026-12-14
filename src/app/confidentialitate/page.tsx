import { getLocale, titleMeta } from "@/lib/locale";

export function generateMetadata() {
  return titleMeta("Politica de confidențialitate", "Privacy policy");
}

export default async function Page() {
  if ((await getLocale()) === "en") return <English />;
  return (
    <article className="mx-auto max-w-2xl space-y-4 text-ink-800">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">Politica de confidențialitate (ciornă)</h1>
      <p className="rounded-xl font-bold bg-amber-50 p-3 text-sm text-amber-900">
        Text provizoriu pentru beta. Versiunea finală, evaluarea de impact (DPIA) și responsabilul cu protecția datelor
        se stabilesc cu un avocat înainte de lansarea publică.
      </p>
      <h2 className="text-lg font-semibold">Ce date prelucrăm și de ce</h2>
      <ul className="list-disc space-y-2 pl-5">
        <li>Cont: nume, e-mail, telefon, ca să îți putem crea și securiza contul.</li>
        <li>Identitate: verificarea se face la un furnizor specializat; noi păstrăm doar rezultatul (verificat / respins), numele confirmat și un hash al CNP-ului pentru a bloca reînscrierea conturilor închise.</li>
        <li>Extrasul de carte funciară: îl folosim doar pentru a confirma că ești proprietar. Îl ștergem după decizie; păstrăm numărul cărții funciare și data verificării.</li>
        <li>Anunțul și fotografiile: sunt publice cât timp anunțul e activ. Adresa exactă nu se afișează.</li>
      </ul>
      <h2 className="text-lg font-semibold">Prospectare</h2>
      <p>
        Dacă ți-am scris în legătură cu un anunț publicat de tine pe altă platformă, am păstrat doar linkul anunțului, data
        și răspunsul tău, ca să nu îți scriem de două ori. Le ștergem automat după 60 de zile. Dacă ai spus „nu”, nu te mai
        contactăm.
      </p>
      <h2 className="text-lg font-semibold">Drepturile tale</h2>
      <p>Acces, rectificare, ștergere, opoziție și plângere la ANSPDCP. Contact: se completează înainte de lansare.</p>
    </article>
  );
}

function English() {
  return (
    <article className="mx-auto max-w-2xl space-y-4 text-ink-800">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">Privacy policy (draft)</h1>
      <p className="rounded-xl font-bold bg-amber-50 p-3 text-sm text-amber-900">
        Provisional text for the beta. The final version, the impact assessment (DPIA) and the data protection officer
        will be set with a lawyer before the public launch. The Romanian version prevails.
      </p>
      <h2 className="text-lg font-semibold">What data we process and why</h2>
      <ul className="list-disc space-y-2 pl-5">
        <li>Account: name, e-mail and phone, so we can create and secure your account.</li>
        <li>Identity: the check is done by a specialist provider; we keep only the result (verified / declined), the confirmed name and a hash of the personal ID number to stop closed accounts from signing up again.</li>
        <li>Land register extract: used only to confirm that you are the owner. We delete it after the decision and keep the land register number and the date of the check.</li>
        <li>The listing and its photos are public while the listing is active. The exact address is never shown.</li>
      </ul>
      <h2 className="text-lg font-semibold">Outreach</h2>
      <p>
        If we contacted you about a listing you published on another platform, we kept only the link, the date and your
        answer, so we do not write to you twice. We delete them automatically after 60 days. If you said “no”, we will not
        contact you again.
      </p>
      <h2 className="text-lg font-semibold">Your rights</h2>
      <p>Access, rectification, erasure, objection and complaint to ANSPDCP (the Romanian data protection authority). Contact: to be completed before launch.</p>
    </article>
  );
}
