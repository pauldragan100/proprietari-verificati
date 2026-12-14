import { getLocale, titleMeta } from "@/lib/locale";

export function generateMetadata() {
  return titleMeta("Termeni și condiții", "Terms and conditions");
}

export default async function Page() {
  if ((await getLocale()) === "en") return <English />;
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

function English() {
  return (
    <article className="mx-auto max-w-2xl space-y-4 text-ink-800">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">Terms and conditions (draft)</h1>
      <p className="rounded-xl font-bold bg-amber-50 p-3 text-sm text-amber-900">
        Provisional text for the beta. The final version will be written with a lawyer before the public launch. The
        Romanian version prevails.
      </p>
      <ul className="list-disc space-y-2 pl-5">
        <li>Only verified owners of the home can publish (identity + land register extract).</li>
        <li>Accounts are personal and may not be lent. Agents and middlemen may not publish.</li>
        <li>The owner declares on their own responsibility that they have not signed an agency contract for the home.</li>
        <li>Any commission, “viewing fee” or “zero commission for the buyer” is forbidden. Breaking this rule leads to the listing being removed and the account closed.</li>
        <li>At most 3 active listings per person.</li>
        <li>Any rejection can be appealed and is reviewed by a person.</li>
        <li>Publishing listings is free during the launch period.</li>
      </ul>
    </article>
  );
}
