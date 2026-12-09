import { EXTRACT_MAX_AGE_DAYS, namesMatch } from "./text";
import type { ExtractReading } from "./ai";

export type Decision = { status: "approved" | "manual_review" | "rejected"; flags: string[]; reason?: string };

/**
 * Regula de decizie pentru un extras CF.
 * AI-ul nu respinge niciodată singur un caz neclar: neclar => revizuire umană.
 */
export function decideOwnership(input: {
  reading: ExtractReading | null;
  identityName: string | null;
  identityApproved: boolean;
  cfNumber: string;
  isCoOwner: boolean;
  today?: Date;
  /** Fără aprobare automată, și cazurile perfecte merg la om, cu recomandarea AI. */
  autoApprove?: boolean;
}): Decision {
  const flags: string[] = [];
  const { reading } = input;
  if (!reading) return { status: "manual_review", flags: ["fără citire automată"] };
  if (!input.identityApproved || !input.identityName) flags.push("identitate neconfirmată");

  const cfDigits = (s: string | null) => (s ?? "").replace(/\D/g, "");
  if (reading.cfNumber && cfDigits(reading.cfNumber) !== cfDigits(input.cfNumber)) {
    // O citire greșită a AI-ului nu trebuie să respingă un proprietar real: respingem automat doar în modul automat.
    return input.autoApprove
      ? { status: "rejected", flags: ["număr CF diferit"], reason: "Numărul cărții funciare din extras nu corespunde celui declarat." }
      : { status: "manual_review", flags: ["număr CF diferit"] };
  }

  const nameOk = input.identityName ? reading.owners.some((o) => namesMatch(input.identityName!, o)) : false;
  if (!nameOk) flags.push("numele nu apare printre proprietari");
  if (reading.owners.length > 1 || input.isCoOwner) flags.push("coproprietari");
  if (reading.encumbrances.length > 0) flags.push("sarcini notate");
  if (reading.looksAuthentic !== true) flags.push("autenticitate neconfirmată");

  if (reading.issuedOn) {
    const ageDays = ((input.today ?? new Date()).getTime() - new Date(reading.issuedOn).getTime()) / 86_400_000;
    if (ageDays > EXTRACT_MAX_AGE_DAYS) flags.push("extras mai vechi de 30 de zile");
  } else flags.push("data emiterii lipsă");

  // Sarcinile (ipotecă etc.) nu blochează vânzarea; doar le arătăm cumpărătorului mai târziu.
  const blocking = flags.filter((f) => f !== "sarcini notate");
  if (blocking.length > 0) return { status: "manual_review", flags };
  return input.autoApprove ? { status: "approved", flags } : { status: "manual_review", flags: ["AI: totul se potrivește", ...flags] };
}
