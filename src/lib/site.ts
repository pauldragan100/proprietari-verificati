// Nume de lucru; se schimbă după verificarea mărcii la OSIM.
export const SITE_NAME = "Proprietari Verificați";
export const SITE_TAGLINE = "Case și apartamente vândute direct de proprietari verificați. Fără agenți, fără comision.";
export const SITE_NAME_EN = "Verified Owners";
export const SITE_TAGLINE_EN = "Flats and houses sold and let directly by verified owners. No agents, no commission.";

// Contact, cereri GDPR și contestații (PV-37): formularul de pe /contact și, dacă e setată în Render, adresa CONTACT_EMAIL.
export const CONTACT_EMAIL = process.env.CONTACT_EMAIL || null;
export const contactHint = (locale: "ro" | "en") =>
  CONTACT_EMAIL
    ? locale === "ro" ? `la ${CONTACT_EMAIL} sau din pagina /contact` : `to ${CONTACT_EMAIL} or via the /contact page`
    : locale === "ro" ? "din pagina /contact" : "via the /contact page";

// Operatorul platformei (Legea 365/2002 și GDPR art. 13): se setează în Render; până atunci pagina spune clar că lipsesc.
export const OPERATOR = {
  name: process.env.OPERATOR_NAME || null,
  id: process.env.OPERATOR_ID || null,
  address: process.env.OPERATOR_ADDRESS || null,
};

export const SITE_URL = (process.env.SITE_URL ?? "https://proprietari-verificati.onrender.com").replace(/\/$/, "");
