import Link from "next/link";
import { getLocale, titleMeta } from "@/lib/locale";

export function generateMetadata() {
  return titleMeta("Cum verificăm proprietarii", "How we verify owners");
}

/** Ce garantează insigna și ce nu (PV-16). */
export default async function Page() {
  const en = (await getLocale()) === "en";
  const h2 = "pt-2 text-lg font-semibold";
  if (en)
    return (
      <article className="mx-auto max-w-2xl space-y-3 text-ink-800">
        <h1 className="text-[28px] font-extrabold">How we verify owners</h1>
        <h2 className={h2}>What we check</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li><b>Identity:</b> a colleague holds a short video call with the person, sees their ID in their hand and compares it with the name in the land register. We keep no copy of the ID.</li>
          <li><b>Control of the home:</b> in the same call, a utility bill for the address in the person’s name.</li>
          <li><b>Ownership:</b> a land register extract (MyEterra) issued in the last 30 days, in which the person appears as owner. The same land register number or the same PDF used by another account is flagged and blocks approval until it is explained.</li>
          <li><b>The listing:</b> every account’s first listing, any listing with an abnormal price and any listing with suspicious wording is checked by a person before it goes live.</li>
        </ol>
        <h2 className={h2}>What the badge does not guarantee</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>It does not replace the notary’s checks: before signing, the notary checks the land register at the date of the contract.</li>
          <li>It does not guarantee the condition of the home or that the photos are recent. Always go to the viewing.</li>
          <li>We do not yet use an automatic identity provider (ID + selfie); the check is done by people.</li>
        </ul>
        <h2 className={h2}>Rules that protect you</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Never pay a deposit, “reservation” or fee before seeing the home and signing at a notary or a contract.</li>
          <li>Messages asking for money are held until a person checks them.</li>
          <li>See something suspicious? <Link href="/contact?tip=frauda" className="underline">Report it</Link>.</li>
        </ul>
      </article>
    );
  return (
    <article className="mx-auto max-w-2xl space-y-3 text-ink-800">
      <h1 className="text-[28px] font-extrabold">Cum verificăm proprietarii</h1>
      <h2 className={h2}>Ce verificăm</h2>
      <ol className="list-decimal space-y-1 pl-5">
        <li><b>Identitatea:</b> un coleg face un apel video scurt cu persoana, îi vede actul de identitate în mână și îl compară cu numele din cartea funciară. Nu păstrăm copii ale actului.</li>
        <li><b>Controlul asupra locuinței:</b> în același apel, o factură de utilități pentru adresă, pe numele persoanei.</li>
        <li><b>Proprietatea:</b> un extras de carte funciară (MyEterra) emis în ultimele 30 de zile, în care persoana apare ca proprietar. Același număr CF sau același PDF folosit de alt cont e semnalat și blochează aprobarea până e lămurit.</li>
        <li><b>Anunțul:</b> primul anunț al fiecărui cont, anunțurile cu preț anormal și cele cu formulări suspecte sunt verificate de un om înainte să apară.</li>
      </ol>
      <h2 className={h2}>Ce nu garantează insigna</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Nu înlocuiește verificările notarului: înainte de semnare, notarul verifică cartea funciară la data contractului.</li>
        <li>Nu garantează starea locuinței sau că pozele sunt recente. Mergi mereu la vizionare.</li>
        <li>Încă nu folosim un furnizor automat de verificare a identității (act + selfie); verificarea e făcută de oameni.</li>
      </ul>
      <h2 className={h2}>Reguli care te protejează</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Nu plăti niciodată avans, „rezervare” sau taxă înainte de a vedea locuința și de a semna la notar sau un contract.</li>
        <li>Mesajele care cer bani sunt reținute până le verifică un om.</li>
        <li>Ai văzut ceva suspect? <Link href="/contact?tip=frauda" className="underline">Raportează</Link>.</li>
      </ul>
    </article>
  );
}
