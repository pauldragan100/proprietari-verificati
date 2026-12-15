import type { MetadataRoute } from "next";
import { sql } from "@/lib/db";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

/** PV-30: toate anunțurile publicate, cu data ultimei modificări. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const rows = await sql<{ id: string; updatedAt: Date }[]>`
    select l.id, l.updated_at from listings l join users u on u.id = l.owner_id and u.status = 'active'
    where l.status = 'published' order by l.published_at desc limit 45000`;
  const fixed = ["", "/anunturi", "/anunturi?tip=inchiriere", "/cum-verificam", "/contact", "/termeni", "/confidentialitate", "/cookies"];
  return [
    ...fixed.map((p) => ({ url: `${SITE_URL}${p}`, changeFrequency: "daily" as const })),
    ...rows.map((r) => ({ url: `${SITE_URL}/anunturi/${r.id}`, lastModified: r.updatedAt, changeFrequency: "weekly" as const })),
  ];
}
