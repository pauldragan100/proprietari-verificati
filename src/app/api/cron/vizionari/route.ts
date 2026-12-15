import { timingSafeEqual } from "node:crypto";
import { runReminders } from "@/lib/viewings";
import { runAccountDeletions, runRetention } from "@/lib/account";
import { expireStaged } from "@/lib/staged";
import { stagedExpireDays } from "@/lib/staged-rules";

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  // Fără secret configurat, endpoint-ul e închis (PV-31).
  if (!secret || secret.length < 16) return false;
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? new URL(req.url).searchParams.get("cheie") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Sarcinile orare: reamintirile de vizionare (cu o zi și cu 2 ore înainte) și ștergerea definitivă
 * a conturilor după perioada de grație. Se apelează din GitHub Actions (.github/workflows/remindere.yml)
 * cu antetul Authorization: Bearer $CRON_SECRET. Apelurile în plus nu trimit nimic de două ori.
 */
export async function GET(req: Request) {
  if (!authorized(req)) return new Response("Forbidden", { status: 403 });
  const r = await runReminders();
  const deleted = await runAccountDeletions();
  await runRetention();
  // Anunțuri pregătite de echipă și neconfirmate: închise doar dacă STAGED_EXPIRE_DAYS e setată (decizia lui Seal, 15 dec 2026).
  const pregatiteInchise = await expireStaged(stagedExpireDays());
  return Response.json({ ...r, conturiSterse: deleted, pregatiteInchise }, { headers: { "cache-control": "no-store" } });
}
