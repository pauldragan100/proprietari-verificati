// Portalurile cunoscute. Fiecare adaptor știe ce domenii are și poate adăuga reguli proprii peste citirea generică
// (JSON-LD, og:*, etichete din text). Un portal nou = o intrare nouă aici.

export type PortalAdapter = {
  id: string;
  label: string;
  hosts: string[];
  /** Notă pentru echipă când portalul nu permite citirea automată. */
  blockedHint?: string;
};

export const PORTALS: PortalAdapter[] = [
  {
    id: "imobiliare",
    label: "imobiliare.ro",
    hosts: ["imobiliare.ro"],
    blockedHint: "imobiliare.ro nu permite citirea automată. Copiază textul anunțului și lipește-l mai jos.",
  },
  { id: "storia", label: "Storia", hosts: ["storia.ro"] },
  { id: "olx", label: "OLX", hosts: ["olx.ro"] },
  { id: "publi24", label: "Publi24", hosts: ["publi24.ro"] },
  { id: "homezz", label: "Homezz", hosts: ["homezz.ro"] },
  { id: "lajumate", label: "LaJumate", hosts: ["lajumate.ro"] },
];

export function portalFor(url: string | null | undefined): PortalAdapter {
  try {
    const host = new URL(String(url)).hostname.toLowerCase();
    const p = PORTALS.find((x) => x.hosts.some((h) => host === h || host.endsWith("." + h)));
    if (p) return p;
    return { id: "altul", label: host.replace(/^www\./, ""), hosts: [host] };
  } catch {
    return { id: "manual", label: "introdus manual", hosts: [] };
  }
}
