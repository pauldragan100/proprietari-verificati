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
