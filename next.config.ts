import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pagini dinamice clasice (sesiune din cookie pe aproape fiecare pagină).
  // Cache Components poate fi activat mai târziu, pagină cu pagină.
  cacheComponents: false,
  experimental: {
    serverActions: {
      // extrase CF (PDF) și fotografii pentru anunțuri
      bodySizeLimit: "25mb",
    },
  },
  serverExternalPackages: ["postgres"],
  poweredByHeader: false,
  // Antete de securitate pe toate răspunsurile (PV-19); CSP-ul cu nonce vine din src/proxy.ts.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
      // Paginile private nu se indexează (PV-30).
      ...["/cont/:path*", "/proprietar/:path*", "/admin/:path*", "/mesaje/:path*", "/vizionari/:path*", "/notificari", "/favorite", "/alerte", "/revendica/:path*"].map((source) => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      })),
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
