import { getCurrentUser, audit } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getStaged } from "@/lib/staged";
import { zip } from "@/lib/zip";

/** Pozele unui anunț pregătit, într-un ZIP. Doar pentru admin și doar dacă acordul proprietarului e înregistrat. */
export async function GET(_req: Request, ctx: RouteContext<"/api/admin/pregatite/[id]/poze">) {
  const u = await getCurrentUser();
  if (!u || u.role !== "admin" || !u.totpEnabled) return new Response("Not found", { status: 404 });
  const { id } = await ctx.params;
  const s = await getStaged(id);
  if (!s) return new Response("Not found", { status: 404 });
  if (!s.consentOn || !s.consentMethod || !s.ownerName)
    return new Response("Înregistrează întâi acordul proprietarului (nume, data, cum).", { status: 403, headers: { "content-type": "text/plain; charset=utf-8" } });
  const photos = s.listingId
    ? await sql<{ data: Buffer }[]>`select data from listing_photos where listing_id = ${s.listingId} order by position`
    : await sql<{ data: Buffer }[]>`select data from staged_photos where staged_id = ${id} order by position, created_at`;
  if (!photos.length) return new Response("Anunțul nu are poze.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  await audit(u.id, "pregatit.export_poze", id, { poze: photos.length });
  const body = zip(photos.map((p, i) => ({ name: `poza-${String(i + 1).padStart(2, "0")}.jpg`, data: p.data })));
  return new Response(new Uint8Array(body), {
    headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="poze-${id.slice(0, 8)}.zip"`, "cache-control": "private, no-store" },
  });
}
