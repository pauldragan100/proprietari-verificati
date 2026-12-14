export const metadata = { title: "Termeni și condiții" };

export default function Page() {
  return (
    <article className="mx-auto max-w-2xl space-y-4 text-ink-800">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">Termeni și condiții (ciornă)</h1>
      <p className="rounded-xl font-bold bg-amber-50 p-3 text-sm text-amber-900">
        Text provizoriu pentru beta. Versiunea finală se scrie împreună cu un avocat înainte de lansarea publică.
      </p>
      <ul className="list-disc space-y-2 pl-5">
        <li>Pe platformă publică doar proprietarii verificați ai locuinței (identitate + extras de carte funciară).</li>
        <li>Contul este personal și nu se împrumută. Agenții și intermediarii nu pot publica.</li>
        <li>Proprietarul declară pe propria răspundere că nu a semnat contract de intermediere pentru locuință.</li>
        <li>Este interzis orice comision, „taxă de vizionare” sau „comision zero la cumpărător”. Încălcarea duce la ștergerea anunțului și închiderea contului.</li>
        <li>Maxim 3 anunțuri active pe persoană.</li>
        <li>Orice respingere poate fi contestată și este revizuită de un om.</li>
        <li>Publicarea anunțurilor este gratuită în perioada de lansare.</li>
      </ul>
    </article>
  );
}
