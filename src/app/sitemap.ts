import type { MetadataRoute } from "next";

import { guides } from "@/config/guides";
import { absoluteUrl, indexablePaths } from "@/config/site";

const guideUpdatedAt = new Map(
  guides.map((guide) => ["/guides/" + guide.slug, guide.updatedAt]),
);

export default function sitemap(): MetadataRoute.Sitemap {
  return indexablePaths.map((pathname) => ({
    url: absoluteUrl(pathname),
    // Build timestamps do not represent changes to page content.
    ...(guideUpdatedAt.has(pathname)
      ? { lastModified: guideUpdatedAt.get(pathname) }
      : {}),
  }));
}
