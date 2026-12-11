import type { NextConfig } from "next";

// Túnel temporal de desarrollo (cloudflared) para probar Mercado Pago: solo en `next dev`.
const devTunnel = process.env.NODE_ENV === "development" ? ["*.trycloudflare.com"] : [];

const nextConfig: NextConfig = {
  cacheComponents: true,
  allowedDevOrigins: devTunnel,
  experimental: { serverActions: { allowedOrigins: devTunnel } },
  partialPrefetching: true,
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
