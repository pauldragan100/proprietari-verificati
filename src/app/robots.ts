import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** PV-30: paginile private nu se indexează; anunțurile publice da. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/cont", "/proprietar", "/admin", "/mesaje", "/vizionari", "/notificari", "/favorite", "/alerte", "/api/"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
