import { statSync } from "node:fs";
import path from "node:path";
import type { MetadataRoute } from "next";

import { absoluteUrl, indexablePaths } from "@/config/site";

const FALLBACK_LAST_MODIFIED = new Date("2026-12-17T00:00:00.000Z");

function getLatestMtime(relativePaths: string[]): Date {
  let latest = 0;

  for (const relPath of relativePaths) {
    try {
      const mtimeMs = statSync(path.join(process.cwd(), relPath)).mtimeMs;
      if (mtimeMs > latest) {
        latest = mtimeMs;
      }
    } catch {
      // Ignore missing files in standalone/serverless environments
    }
  }

  return latest > 0 ? new Date(latest) : FALLBACK_LAST_MODIFIED;
}

function getLastModifiedForPath(pathname: string): Date {
  if (pathname === "/") {
    return getLatestMtime(["src/app/page.tsx", "src/components/home/home-hero.tsx"]);
  }
  if (pathname === "/tools") {
    return getLatestMtime(["src/app/tools/page.tsx", "src/config/tools.ts"]);
  }
  if (pathname === "/privacy") {
    return getLatestMtime(["src/app/privacy/page.tsx"]);
  }
  if (pathname === "/about") {
    return getLatestMtime(["src/app/about/page.tsx"]);
  }
  if (pathname === "/ai-tools/chat-with-pdf") {
    return getLatestMtime(["src/app/ai-tools/chat-with-pdf/page.tsx"]);
  }
  if (pathname === "/guides") {
    return getLatestMtime(["src/app/guides/page.tsx", "src/config/guides.ts"]);
  }
  if (pathname.startsWith("/guides/")) {
    return getLatestMtime([
      "src/app/guides/[slug]/page.tsx",
      "src/config/guides.ts",
    ]);
  }
  if (pathname.startsWith("/compare/")) {
    return getLatestMtime([
      "src/app/compare/[product]/page.tsx",
      "src/config/comparisons.ts",
    ]);
  }
  if (pathname.startsWith("/for/")) {
    return getLatestMtime([
      "src/app/for/[audience]/page.tsx",
      "src/config/industries.ts",
    ]);
  }
  if (pathname.startsWith("/tools/")) {
    return getLatestMtime([
      "src/app/tools/[tool]/page.tsx",
      "src/config/tools.ts",
      "src/config/tool-seo.ts",
    ]);
  }

  return FALLBACK_LAST_MODIFIED;
}

export default function sitemap(): MetadataRoute.Sitemap {
  return indexablePaths.map((pathname) => ({
    url: absoluteUrl(pathname),
    lastModified: getLastModifiedForPath(pathname),
    changeFrequency: "weekly" as const,
    priority: pathname === "/" ? 1 : pathname.split("/").length > 2 ? 0.9 : 0.8,
  }));
}
