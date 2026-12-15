import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { tokenHash, validTokenShape } from "@/lib/staged";

/** Poza unui anunț pregătit de echipă: doar pentru admin sau pentru proprietar, cu linkul lui (?t=). */
export async function GET(req: Request, ctx: RouteContext<"/api/foto-pregatita/[id]">) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const small = q.get("m") === "1";
  const t = q.get("t");
  const [p] = await sql<{ mime: string; data: Buffer; tokenHash: string | null; status: string; expired: boolean }[]>`
    select ph.mime, ${small ? sql`coalesce(ph.thumb, ph.data)` : sql`ph.data`} as data, s.token_hash, s.status,
           coalesce(s.token_expires_at < now(), false) as expired
    from staged_photos ph join staged_listings s on s.id = ph.staged_id where ph.id = ${id}`;
  if (!p) return new Response("Not found", { status: 404 });
  const byToken = validTokenShape(t) && p.status === "invited" && !p.expired && p.tokenHash === tokenHash(t);
  if (!byToken) {
    const u = await getCurrentUser();
    if (u?.role !== "admin") return new Response("Not found", { status: 404 });
  }
  return new Response(new Uint8Array(p.data), {
    headers: { "content-type": p.mime, "cache-control": "private, no-store", "x-content-type-options": "nosniff" },
  });
}
