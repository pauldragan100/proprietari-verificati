import Link from "next/link";
import { getLocale, titleMeta } from "@/lib/locale";
import { OperatorBlock } from "@/components/legal/operator";

export function generateMetadata() {
  return titleMeta("Politica de confidențialitate", "Privacy policy");
}

const UPDATED = "15 decembrie 2026";
const h2 = "pt-2 text-lg font-semibold";
const th = "border border-ink-200 bg-ink-50 p-2 text-left align-top";
const td = "border border-ink-200 p-2 align-top";

type Row = [string, string, string, string, string];

const ROWS_RO: Row[] = [
  ["Contul tău", "nume, e-mail, telefon, parolă (doar hash), limba, data creării", "executarea contractului (art. 6(1)(b))", "cât timp ai cont + 14 zile după cererea de ștergere", "Render (găzduire)"],
  ["Securitatea contului", "IP-ul încercărilor de autentificare, jurnalul acțiunilor, 2FA (doar pentru cine îl activează)", "interes legitim: prevenirea accesului neautorizat (art. 6(1)(f))", "încercările: 1 zi; jurnalul: 12 luni", "Render"],
  ["Confirmarea identității proprietarului", "numele de pe act, nota echipei despre cum a fost văzut actul (fără serie/CNP)", "interes legitim: prevenirea fraudei și a impersonării (art. 6(1)(f))", "cât timp ai cont", "Render"],
  ["Verificarea calității de proprietar", "extrasul de carte funciară (PDF), numărul CF, județul, adresa, coproprietarii declarați", "interes legitim: prevenirea anunțurilor false (art. 6(1)(f))", "PDF-ul: se șterge la decizie; restul: cât timp ai cont", "Render; Anthropic (SUA), doar dacă e activă citirea automată a extrasului"],
  ["Prevenirea reutilizării documentelor", "amprenta (hash SHA-256) a extrasului și numărul CF normalizat, fără nume", "interes legitim: prevenirea fraudei (art. 6(1)(f))", "nelimitat (nu identifică o persoană)", "Render"],
  ["Anunțuri", "titlu, descriere, preț, suprafață, poze (fără date GPS), zona; adresa exactă NU se publică", "executarea contractului", "cât timp anunțul există", "public pe site; Render"],
  ["Vizionări", "ora, anunțul, starea; adresa exactă se trimite doar vizitatorului confirmat", "executarea contractului", "12 luni după vizionare", "Render; OpenStreetMap Nominatim și OSRM (adresa/coordonatele locuinței, pentru traseu)"],
  ["Mesaje", "textul mesajelor dintre cumpărător și proprietar", "executarea contractului; interes legitim pentru moderarea fraudelor", "cât timp există contul oricăruia dintre participanți", "Render; Anthropic (SUA), doar dacă e activă moderarea automată"],
  ["Agentul virtual (căutare)", "ce scrii agentului, anunțurile găsite, contul (dacă ești autentificat) sau un identificator aleator din cookie-ul pv_asist", "interes legitim: să te ajutăm să găsești o locuință la cererea ta (art. 6(1)(f))", "30 de zile", "Render; Anthropic (SUA)"],
  ["Răspunsuri automate", "mesajele conversației, datele publice ale anunțului, notițele proprietarului", "executarea contractului, la cererea proprietarului care a pornit asistentul", "ca mesajele", "Render; Anthropic (SUA), doar dacă proprietarul a pornit asistentul"],
  ["E-mailuri", "adresa ta, conținutul notificării", "executarea contractului", "conform furnizorului (max. 30 de zile)", "Resend (SUA), doar dacă trimiterea e-mailurilor e activă"],
  ["Hărți", "IP-ul tău când se încarcă harta", "interes legitim: afișarea zonei", "nu păstrăm", "OpenStreetMap (tile-uri)"],
  ["Parole compromise", "primele 5 caractere din hash-ul SHA-1 al parolei noi (nu parola)", "interes legitim: securitatea contului", "nu păstrăm", "Have I Been Pwned"],
  ["Contact și cereri", "nume, e-mail, mesajul", "interes legitim / obligație legală pentru cereri GDPR (art. 6(1)(c))", "24 de luni", "Render"],
];

const ROWS_EN: Row[] = [
  ["Your account", "name, e-mail, phone, password (hash only), language, sign-up date", "contract (art. 6(1)(b))", "while you have an account + 14 days after a deletion request", "Render (hosting)"],
  ["Account security", "IP of login attempts, activity log, 2FA (only if you turn it on)", "legitimate interest: preventing unauthorised access (art. 6(1)(f))", "attempts: 1 day; log: 12 months", "Render"],
  ["Owner identity confirmation", "name on the ID, our note on how the ID was seen (no ID number)", "legitimate interest: preventing fraud and impersonation", "while you have an account", "Render"],
  ["Ownership check", "land register extract (PDF), land register number, county, address, declared co-owners", "legitimate interest: preventing fake listings", "PDF: deleted at decision; the rest: while you have an account", "Render; Anthropic (USA), only if automatic reading is on"],
  ["Preventing document reuse", "SHA-256 fingerprint of the extract and normalised land register number, no names", "legitimate interest: preventing fraud", "unlimited (does not identify a person)", "Render"],
  ["Listings", "title, description, price, area, photos (no GPS data), area; the exact address is NOT published", "contract", "while the listing exists", "public on the site; Render"],
  ["Viewings", "time, listing, status; the exact address goes only to the confirmed visitor", "contract", "12 months after the viewing", "Render; OpenStreetMap Nominatim and OSRM (home address/coordinates, for routes)"],
  ["Messages", "text of messages between buyer and owner", "contract; legitimate interest in fraud moderation", "while either participant's account exists", "Render; Anthropic (USA), only if automatic moderation is on"],
  ["Virtual agent (search)", "what you write to the agent, the listings found, your account (if logged in) or a random identifier from the pv_asist cookie", "legitimate interest: helping you find a home at your request", "30 days", "Render; Anthropic (USA)"],
  ["Automatic replies", "conversation messages, the public listing data, the owner’s notes", "contract, at the request of the owner who turned the assistant on", "same as messages", "Render; Anthropic (USA), only if the owner turned the assistant on"],
  ["E-mails", "your address, the notification content", "contract", "per the provider (max. 30 days)", "Resend (USA), only if e-mail sending is on"],
  ["Maps", "your IP when the map loads", "legitimate interest: showing the area", "not kept", "OpenStreetMap (tiles)"],
  ["Breached passwords", "first 5 characters of the SHA-1 hash of a new password (not the password)", "legitimate interest: account security", "not kept", "Have I Been Pwned"],
  ["Contact and requests", "name, e-mail, message", "legitimate interest / legal obligation for GDPR requests (art. 6(1)(c))", "24 months", "Render"],
];

function Table({ rows, head }: { rows: Row[]; head: string[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>{head.map((h) => <th key={h} scope="col" className={th}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]}>
              <th scope="row" className={th}>{r[0]}</th>
              {r.slice(1).map((c, i) => <td key={i} className={td}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function Page() {
  if ((await getLocale()) === "en") return <English />;
  return (
    <article className="mx-auto max-w-4xl space-y-4 text-ink-800">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">Politica de confidențialitate</h1>
      <p className="text-sm text-ink-600">Actualizată la {UPDATED}. Versiune de lucru, de validat cu un jurist înainte de lansarea publică.</p>
      <h2 className={h2}>Cine prelucrează datele</h2>
      <OperatorBlock />
      <h2 className={h2}>Ce date, de ce, pe ce temei și cât timp</h2>
      <Table rows={ROWS_RO} head={["Scop", "Date", "Temei (GDPR)", "Cât le păstrăm", "Cine le mai primește"]} />
      <h2 className={h2}>Ce NU facem</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Nu cerem și nu păstrăm CNP-ul, seria actului sau copii ale actului de identitate.</li>
        <li>Nu publicăm adresa exactă, numărul de telefon sau e-mailul proprietarului.</li>
        <li>Nu vindem date și nu folosim cookie-uri de reclamă sau de analiză.</li>
        <li>Nu luăm decizii exclusiv automate cu efect asupra ta: orice respingere e decisă sau verificată de un om.</li>
      </ul>
      <h2 className={h2}>Transferuri în afara UE</h2>
      <p>
        Datele sunt găzduite în UE (Frankfurt), la Render Services, Inc. Anthropic și Resend sunt companii din SUA; le folosim doar
        când funcțiile respective sunt active, pe baza clauzelor contractuale standard ale Comisiei Europene sau a cadrului UE-SUA
        privind protecția datelor, după caz.
      </p>
      <h2 className={h2}>Drepturile tale</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li><b>Acces și portabilitate:</b> descarci oricând datele tale din <Link href="/cont" className="underline">Contul meu</Link> (JSON).</li>
        <li><b>Rectificare:</b> modifici numele și telefonul din Contul meu; numele confirmat prin verificare se schimbă doar după o nouă verificare.</li>
        <li><b>Ștergere:</b> din Contul meu; contul se închide imediat, datele se șterg după 14 zile.</li>
        <li><b>Restricționare și opoziție:</b> prin <Link href="/contact" className="underline">formularul de contact</Link> (tip „Cerere GDPR”). Răspundem în cel mult 30 de zile.</li>
        <li><b>Plângere:</b> la Autoritatea Națională de Supraveghere a Prelucrării Datelor cu Caracter Personal (ANSPDCP), www.dataprotection.ro.</li>
      </ul>
      <h2 className={h2}>Securitate și incidente</h2>
      <p>
        Parolele sunt păstrate doar ca hash bcrypt; accesul echipei la administrare cere autentificare în doi pași; fiecare deschidere a unui extras CF
        e înregistrată. Dacă o încălcare a securității datelor îți poate afecta drepturile, notificăm ANSPDCP în 72 de ore și te anunțăm fără întârziere.
      </p>
      <h2 className={h2}>Cookie-uri</h2>
      <p>Folosim doar cookie-uri strict necesare. Detalii în <Link href="/cookies" className="underline">politica de cookie-uri</Link>.</p>
    </article>
  );
}

function English() {
  return (
    <article className="mx-auto max-w-4xl space-y-4 text-ink-800">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">Privacy policy</h1>
      <p className="text-sm text-ink-600">Updated on 15 December 2026. Working version, to be validated with a lawyer before the public launch. The Romanian version prevails.</p>
      <h2 className={h2}>Who processes the data</h2>
      <OperatorBlock en />
      <h2 className={h2}>What data, why, on what basis and for how long</h2>
      <Table rows={ROWS_EN} head={["Purpose", "Data", "Legal basis (GDPR)", "Kept for", "Also received by"]} />
      <h2 className={h2}>What we do NOT do</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>We do not ask for or keep your personal ID number, ID series or copies of your ID.</li>
        <li>We do not publish the owner’s exact address, phone or e-mail.</li>
        <li>We do not sell data and use no advertising or analytics cookies.</li>
        <li>We take no solely automated decisions affecting you: every rejection is made or checked by a person.</li>
      </ul>
      <h2 className={h2}>Transfers outside the EU</h2>
      <p>
        Data is hosted in the EU (Frankfurt) by Render Services, Inc. Anthropic and Resend are US companies; we use them only when those
        features are on, under the European Commission’s standard contractual clauses or the EU-US Data Privacy Framework, as applicable.
      </p>
      <h2 className={h2}>Your rights</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li><b>Access and portability:</b> download your data at any time from <Link href="/cont" className="underline">My account</Link> (JSON).</li>
        <li><b>Rectification:</b> change your name and phone in My account; a name confirmed by verification changes only after a new check.</li>
        <li><b>Erasure:</b> from My account; the account closes at once and data is deleted after 14 days.</li>
        <li><b>Restriction and objection:</b> via the <Link href="/contact" className="underline">contact form</Link> (type “GDPR request”). We answer within 30 days.</li>
        <li><b>Complaint:</b> to the Romanian data protection authority (ANSPDCP), www.dataprotection.ro.</li>
      </ul>
      <h2 className={h2}>Security and incidents</h2>
      <p>
        Passwords are stored only as bcrypt hashes; team access to administration requires two-step login; every opening of a land register
        extract is logged. If a data breach may affect your rights, we notify ANSPDCP within 72 hours and tell you without delay.
      </p>
      <h2 className={h2}>Cookies</h2>
      <p>We use only strictly necessary cookies. See the <Link href="/cookies" className="underline">cookie policy</Link>.</p>
    </article>
  );
}
