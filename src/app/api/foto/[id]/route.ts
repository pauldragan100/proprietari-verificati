import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { stripImageMetadata } from "@/lib/image-meta";

/** O poză de anunț; cu ?m=1 varianta mică (800 px) pentru liste și carduri (PV-28). */
export async function GET(req: Request, ctx: RouteContext<"/api/foto/[id]">) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const small = new URL(req.url).searchParams.get("m") === "1";
  const [p] = await sql<{ mime: string; data: Buffer; status: string; ownerId: string; processed: boolean }[]>`
    select ph.mime, ${small ? sql`coalesce(ph.thumb, ph.data)` : sql`ph.data`} as data, l.status, l.owner_id,
           ph.processed_at is not null as processed
    from listing_photos ph join listings l on l.id = ph.listing_id
    where ph.id = ${id}`;
  if (!p) return new Response("Not found", { status: 404 });
  if (p.status !== "published") {
    const u = await getCurrentUser();
    if (!u || (u.id !== p.ownerId && u.role !== "admin")) return new Response("Not found", { status: 404 });
  }
  // Pozele re-encodate nu mai au metadate; celelalte se curăță și la livrare.
  const body = p.processed ? p.data : stripImageMetadata(p.data, p.mime);
  return new Response(new Uint8Array(body), {
    headers: {
      "content-type": p.mime,
      "cache-control": p.status === "published" ? "public, max-age=86400" : "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
