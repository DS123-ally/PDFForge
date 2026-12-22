import { comparisons } from "@/config/comparisons";
import { guides } from "@/config/guides";
import { industries } from "@/config/industries";
import { tools } from "@/config/tools";

export const siteName = "PDFForge";
export const siteOrigin = "https://pdfforge.cv";

export function absoluteUrl(path = "/") {
  return new URL(path, siteOrigin).toString();
}

export const noIndex = { index: false, follow: false } as const;

export const noindexPaths = [
  "/health",
  "/offline",
  "/workspace",
  "/tools/merge-pdf/states",
] as const;

export const indexablePaths = [
  "/",
  "/tools",
  "/privacy",
  "/ai-tools/chat-with-pdf",
  "/about",
  "/guides",
  ...guides.map((guide) => `/guides/${guide.slug}`),
  ...comparisons.map((page) => `/compare/${page.slug}`),
  ...industries.map((page) => `/for/${page.slug}`),
  ...tools.map((tool) => `/tools/${tool.slug}`),
  "/tools/mask-aadhaar-pan-pdf",
] as const;
