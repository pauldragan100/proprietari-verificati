import "server-only";

/**
 * Rezultatul citirii unui extras de carte funciară.
 * Etapa 2: implementarea reală cu Claude (Sonnet) citește PDF-ul și completează câmpurile.
 */
export type ExtractReading = {
  owners: string[]; // partea a II-a
  encumbrances: string[]; // partea a III-a: ipoteci, sechestre, litigii
  cfNumber: string | null;
  address: string | null;
  issuedOn: string | null; // YYYY-MM-DD
  looksAuthentic: boolean | null;
};

export function aiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

/**
 * Citește extrasul. Fără cheie API întoarce null, iar cazul merge la revizuire umană.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function readLandRegistryExtract(_pdf: Buffer): Promise<ExtractReading | null> {
  if (!aiConfigured()) return null;
  // Se conectează în etapa 2 (verificarea AI a extrasului).
  return null;
}
