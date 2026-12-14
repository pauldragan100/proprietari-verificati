export const metadata = { title: "Politica de confidențialitate" };

export default function Page() {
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
