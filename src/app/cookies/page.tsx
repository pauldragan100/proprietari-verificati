import { getLocale, titleMeta } from "@/lib/locale";

export function generateMetadata() {
  return titleMeta("Politica de cookie-uri", "Cookie policy");
}

const COOKIES = [
  { name: "pv_session", ro: "Te ține autentificat (criptat, HttpOnly). Fără el nu poți intra în cont.", en: "Keeps you logged in (encrypted, HttpOnly). Without it you cannot log in.", ttl: "14 zile / 14 days" },
  { name: "pv_asist", ro: "Un identificator aleator, pus doar dacă scrii agentului virtual fără cont, ca să-ți regăsești conversația.", en: "A random identifier, set only if you write to the virtual agent without an account, so you can find your conversation again.", ttl: "30 de zile / 30 days" },
  { name: "lang", ro: "Limba aleasă (română sau engleză).", en: "Your chosen language (Romanian or English).", ttl: "12 luni / 12 months" },
  { name: "traseu", ro: "Anunțurile adăugate în traseul de vizionări.", en: "Listings added to your viewing route.", ttl: "30 de zile / 30 days" },
];

/** Doar cookie-uri strict necesare, deci fără banner de consimțământ (art. 4(5) Legea 506/2004) (PV-37). */
export default async function Page() {
  const en = (await getLocale()) === "en";
  return (
    <article className="mx-auto max-w-2xl space-y-4 text-ink-800">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">{en ? "Cookie policy" : "Politica de cookie-uri"}</h1>
      <p>
        {en
          ? "We use only cookies that are strictly necessary for the site to work. We use no advertising, analytics or third-party tracking cookies, so we do not ask for consent. The map loads images from OpenStreetMap, which sees your IP address but sets no cookies."
          : "Folosim doar cookie-uri strict necesare funcționării site-ului. Nu folosim cookie-uri de reclamă, de analiză sau de urmărire de la terți, așa că nu cerem consimțământ. Harta încarcă imagini de la OpenStreetMap, care vede adresa ta IP, dar nu pune cookie-uri."}
      </p>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            <th scope="col" className="border border-ink-200 bg-ink-50 p-2 text-left">{en ? "Name" : "Nume"}</th>
            <th scope="col" className="border border-ink-200 bg-ink-50 p-2 text-left">{en ? "Purpose" : "Scop"}</th>
            <th scope="col" className="border border-ink-200 bg-ink-50 p-2 text-left">{en ? "Lasts" : "Durată"}</th>
          </tr>
        </thead>
        <tbody>
          {COOKIES.map((c) => (
            <tr key={c.name}>
              <td className="border border-ink-200 p-2 font-mono">{c.name}</td>
              <td className="border border-ink-200 p-2">{en ? c.en : c.ro}</td>
              <td className="border border-ink-200 p-2">{c.ttl}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>{en ? "You can delete cookies from your browser settings at any time; you will be logged out." : "Poți șterge oricând cookie-urile din setările browserului; vei fi scos din cont."}</p>
    </article>
  );
}
