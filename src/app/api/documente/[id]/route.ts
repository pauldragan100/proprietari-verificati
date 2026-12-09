import { sql } from "@/lib/db";
import { audit, getCurrentUser } from "@/lib/auth";

// Doar administratorii văd extrasele CF, iar fiecare deschidere se înregistrează.
export async function GET(_: Request, ctx: RouteContext<"/api/documente/[id]">) {
  const u = await getCurrentUser();
  if (!u || u.role !== "admin") return new Response("Not found", { status: 404 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const [d] = await sql<{ mime: string; data: Buffer }[]>`select mime, data from documents where id = ${id}`;
  if (!d) return new Response("Not found", { status: 404 });
  await audit(u.id, "document.vizualizat", id);
  return new Response(new Uint8Array(d.data), {
    headers: {
      "content-type": d.mime,
      "content-disposition": "inline",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
