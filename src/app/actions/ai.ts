"use server";

import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { aiConfigured, writeListingDescription } from "@/lib/ai";
import { agencySignals } from "@/lib/text";
import { getL } from "@/lib/locale";
import { placeText } from "@/lib/ro-geo";

export async function suggestDescription(input: {
  propertyId: string;
  rooms: string;
  areaM2: string;
  floor: string;
  yearBuilt: string;
  notes: string;
}): Promise<{ text?: string; error?: string }> {
  const user = await requireUser(["owner", "admin"]);
  const L = await getL();
  if (!aiConfigured()) return { error: L("Asistentul AI nu e încă activ. Scrie descrierea tu.", "The AI assistant is not active yet. Please write the description yourself.") };
  const notes = input.notes.trim().slice(0, 2000);
  if (notes.length < 20) return { error: L("Scrie câteva notițe despre locuință (ce ai renovat, ce e aproape, ce îți place).", "Write a few notes about the home (what you renovated, what is nearby, what you like).") };
  const rooms = Number(input.rooms);
  const area = Number(input.areaM2);
  if (!rooms || !area) return { error: L("Completează întâi camerele și suprafața.", "Fill in rooms and floor area first.") };

  const [p] = await sql<{ kind: string; county: string; locality: string | null; sector: string | null }[]>`
    select kind, county, locality, sector from properties where id = ${input.propertyId} and owner_id = ${user.id}`;
  if (!p) return { error: L("Locuința nu a fost găsită.", "Home not found.") };

  // Limită simplă de cost: 20 de propuneri pe zi pe cont.
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from audit_log where actor_id = ${user.id} and action = 'ai.descriere'
      and created_at > now() - interval '1 day'`;
  if (n >= 20) return { error: L("Ai folosit azi toate propunerile AI. Încearcă mâine.", "You have used all of today’s AI suggestions. Try again tomorrow.") };
  await sql`insert into audit_log (actor_id, action) values (${user.id}, 'ai.descriere')`;

  const text = await writeListingDescription({
    kind: p.kind,
    sector: placeText(p, "ro"),
    rooms,
    areaM2: area,
    floor: input.floor || undefined,
    yearBuilt: Number(input.yearBuilt) || undefined,
    notes,
  });
  if (!text) return { error: L("Nu am putut genera descrierea acum. Încearcă din nou.", "We could not write the description right now. Please try again.") };
  if (agencySignals(text).length) return { error: L("Propunerea nu a trecut filtrul. Încearcă din nou.", "The suggestion did not pass our filter. Please try again.") };
  return { text };
}
