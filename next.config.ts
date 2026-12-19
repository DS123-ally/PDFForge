import type { NextConfig } from "next";

import { getSecurityHeaders } from "./src/config/security-headers";

const nextConfig: NextConfig = {
  // Migrate browsers that cached the former immutable, unversioned dev chunks.
  // A new URL is needed: changing response headers cannot expire a fresh cache entry.
  ...(process.env.NODE_ENV === "development"
    ? { deploymentId: "pdfforge-dev-cache-v2" }
    : {}),
  allowedDevOrigins: ["192.168.0.100"],
  ...(process.env.VERCEL ? {} : { output: "standalone" }),
  poweredByHeader: false,
  trailingSlash: false,
  images: {
    formats: ["image/avif", "image/webp"],
  },
  redirects: async () => [
    {
      source: "/:path*",
      has: [{ type: "host", value: "www.pdfforge.cv" }],
      destination: "https://pdfforge.cv/:path*",
      permanent: true,
    },
  ],
  headers: async () => [
    {
      source: "/:path*",
      headers: getSecurityHeaders(),
    },
    {
      source: "/ocr/:path*",
      headers: [
        {
          key: "Cache-Control",
          value: "public, max-age=31536000, immutable",
        },
      ],
    },
    {
      source: "/office-engine/:path*",
      headers: [
        { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        {
          key: "Content-Security-Policy",
          value:
            "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'",
        },
      ],
    },
    {
      source: "/health",
      headers: [
        {
          key: "Cache-Control",
          value: "no-store",
        },
        {
          key: "X-Robots-Tag",
          value: "noindex, nofollow",
        },
      ],
    },
    {
      source: "/sw.js",
      headers: [
        {
          key: "Cache-Control",
          value: "no-cache, no-store, must-revalidate",
        },
        {
          key: "Service-Worker-Allowed",
          value: "/",
        },
      ],
    },
    {
      source: "/offline-assets.json",
      headers: [{ key: "Cache-Control", value: "no-store" }],
    },
    {
      source: "/manifest.webmanifest",
      headers: [
        {
          key: "Cache-Control",
          value: "public, max-age=0, must-revalidate",
        },
      ],
    },
  ],
};

export default nextConfig;
