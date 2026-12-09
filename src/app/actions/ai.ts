"use server";

import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { aiConfigured, writeListingDescription } from "@/lib/ai";
import { agencySignals } from "@/lib/text";

export async function suggestDescription(input: {
  propertyId: string;
  rooms: string;
  areaM2: string;
  floor: string;
  yearBuilt: string;
  notes: string;
}): Promise<{ text?: string; error?: string }> {
  const user = await requireUser(["owner", "admin"]);
  if (!aiConfigured()) return { error: "Asistentul AI nu e încă activ. Scrie descrierea tu." };
  const notes = input.notes.trim().slice(0, 2000);
  if (notes.length < 20) return { error: "Scrie câteva notițe despre locuință (ce ai renovat, ce e aproape, ce îți place)." };
  const rooms = Number(input.rooms);
  const area = Number(input.areaM2);
  if (!rooms || !area) return { error: "Completează întâi camerele și suprafața." };

  const [p] = await sql<{ kind: string; sector: string }[]>`
    select kind, sector from properties where id = ${input.propertyId} and owner_id = ${user.id}`;
  if (!p) return { error: "Locuința nu a fost găsită." };

  // Limită simplă de cost: 20 de propuneri pe zi pe cont.
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from audit_log where actor_id = ${user.id} and action = 'ai.descriere'
      and created_at > now() - interval '1 day'`;
  if (n >= 20) return { error: "Ai folosit azi toate propunerile AI. Încearcă mâine." };
  await sql`insert into audit_log (actor_id, action) values (${user.id}, 'ai.descriere')`;

  const text = await writeListingDescription({
    kind: p.kind,
    sector: p.sector,
    rooms,
    areaM2: area,
    floor: input.floor || undefined,
    yearBuilt: Number(input.yearBuilt) || undefined,
    notes,
  });
  if (!text) return { error: "Nu am putut genera descrierea acum. Încearcă din nou." };
  if (agencySignals(text).length) return { error: "Propunerea nu a trecut filtrul. Încearcă din nou." };
  return { text };
}
