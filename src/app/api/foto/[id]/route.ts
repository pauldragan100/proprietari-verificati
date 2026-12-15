import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { stripImageMetadata } from "@/lib/image-meta";

export async function GET(_: Request, ctx: RouteContext<"/api/foto/[id]">) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const [p] = await sql<{ mime: string; data: Buffer; status: string; ownerId: string }[]>`
    select ph.mime, ph.data, l.status, l.owner_id from listing_photos ph join listings l on l.id = ph.listing_id
    where ph.id = ${id}`;
  if (!p) return new Response("Not found", { status: 404 });
  if (p.status !== "published") {
    const u = await getCurrentUser();
    if (!u || (u.id !== p.ownerId && u.role !== "admin")) return new Response("Not found", { status: 404 });
  }
  // Și la livrare, pentru pozele încărcate înainte de curățarea la încărcare.
  return new Response(new Uint8Array(stripImageMetadata(p.data, p.mime)), {
    headers: {
      "content-type": p.mime,
      "cache-control": p.status === "published" ? "public, max-age=86400" : "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
