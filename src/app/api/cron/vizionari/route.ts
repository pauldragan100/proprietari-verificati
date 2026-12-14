import { runReminders } from "@/lib/viewings";

/**
 * Trimite reamintirile de vizionare scadente (cu o zi și cu 2 ore înainte).
 * Se apelează din oră în oră (GitHub Actions, .github/workflows/remindere.yml). Fiecare reamintire
 * pleacă o singură dată, deci apelurile în plus nu fac rău. Cu CRON_SECRET setat, cere ?cheie=…
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && new URL(req.url).searchParams.get("cheie") !== secret) return new Response("Forbidden", { status: 403 });
  const r = await runReminders();
  return Response.json(r, { headers: { "cache-control": "no-store" } });
}
