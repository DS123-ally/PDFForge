import { describe, expect, it } from "vitest";

import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { aadhaarPanPath, aadhaarPanSeo } from "@/config/aadhaar-pan";
import { comparisons } from "@/config/comparisons";
import { industries } from "@/config/industries";
import { countGuideWords, guides } from "@/config/guides";
import { indexablePaths } from "@/config/site";
import { tools } from "@/config/tools";
import {
  assertToolSeoCoverage,
  getRelatedTools,
  getToolSeo,
  toolSeo,
} from "@/config/tool-seo";
import { getToolHref, getWorkspaceHref } from "@/lib/privacy/tool-location";
import { createPageMetadata } from "@/lib/seo/metadata";
import {
  buildGuideJsonLd,
  buildHomeJsonLd,
  buildToolJsonLd,
  serializeJsonLd,
} from "@/lib/seo/json-ld";

describe("tool SEO coverage", () => {
  it("covers every completed tool with unique copy", () => {
    expect(assertToolSeoCoverage()).toBe(true);

    const titles = toolSeo.map((entry) => entry.pageTitle);
    const descriptions = toolSeo.map((entry) => entry.metaDescription);

    expect(new Set(titles).size).toBe(titles.length);
    expect(new Set(descriptions).size).toBe(descriptions.length);
    expect(titles).toHaveLength(tools.length);
  });

  it("keeps related tools on completed public slugs", () => {
    for (const entry of toolSeo) {
      expect(entry.faqs.length).toBeGreaterThanOrEqual(3);
      expect(entry.steps.length).toBeGreaterThanOrEqual(3);
      expect(getRelatedTools(entry.slug).length).toBeGreaterThan(0);
    }
  });
});

describe("indexable routes", () => {
  it("publishes short unique titles and links the masking guide to its tool", () => {
    const titles = [
      ...toolSeo.map((entry) => entry.pageTitle),
      ...guides.map((entry) => entry.metaTitle),
      ...comparisons.map((entry) => entry.title),
      ...industries.map((entry) => entry.title),
      aadhaarPanSeo.pageTitle,
    ].map((title) => {
      const metadata = createPageMetadata({
        title,
        description: "Example",
        path: "/",
      });
      return (metadata.title as { absolute: string }).absolute;
    });
    expect(new Set(titles).size).toBe(titles.length);
    expect(titles.every((title) => title.length < 60)).toBe(true);
    expect(indexablePaths).toContain(aadhaarPanPath);
    expect(
      sitemap().some(
        (entry) => entry.url === `https://pdfforge.cv${aadhaarPanPath}`,
      ),
    ).toBe(true);
    expect(
      guides.find((guide) => guide.slug === "how-to-mask-aadhaar-pan-in-pdf")
        ?.primaryTool.href,
    ).toBe(aadhaarPanPath);
    const metadata = createPageMetadata({
      title: aadhaarPanSeo.pageTitle,
      description: aadhaarPanSeo.metaDescription,
      path: aadhaarPanPath,
    });
    expect(metadata.alternates?.canonical).toBe(
      `https://pdfforge.cv${aadhaarPanPath}`,
    );
  });

  it("includes public pages and completed tools only", () => {
    expect(indexablePaths).toContain("/");
    expect(indexablePaths).toContain("/tools");
    expect(indexablePaths).toContain("/privacy");
    expect(indexablePaths).toContain("/ai-tools/chat-with-pdf");
    expect(indexablePaths).toContain("/about");
    expect(indexablePaths).toContain("/compare/ilovepdf");
    expect(indexablePaths).toContain("/compare/smallpdf");
    expect(indexablePaths).toContain("/compare/adobe");
    expect(indexablePaths).toContain("/for/ca-firms");
    expect(indexablePaths).toContain("/for/law-firms");
    expect(indexablePaths).toContain("/for/hr");
    expect(indexablePaths).toContain("/guides");
    for (const guide of guides) {
      expect(indexablePaths).toContain(`/guides/${guide.slug}`);
    }
    expect(indexablePaths).not.toContain("/workspace");
    expect(indexablePaths).not.toContain("/offline");
    expect(indexablePaths).not.toContain("/health");
    expect(indexablePaths).not.toContain("/tools/merge-pdf/states");

    for (const tool of tools) {
      expect(indexablePaths).toContain(`/tools/${tool.slug}`);
    }
  });

  it("publishes only known content update dates and allows noindex pages to be crawled", () => {
    const entries = sitemap();
    const guide = entries.find((entry) =>
      entry.url.endsWith("/guides/how-to-remove-metadata-from-pdf"),
    );
    const tool = entries.find((entry) =>
      entry.url.endsWith("/tools/merge-pdf"),
    );

    expect(guide?.lastModified).toBe("2026-12-19");
    expect(tool?.lastModified).toBeUndefined();
    expect(robots().rules).toEqual({ userAgent: "*", allow: "/" });
  });
});

describe("structured data", () => {
  it("serializes FAQ and breadcrumb JSON-LD without raw script tags", () => {
    const tool = tools.find((entry) => entry.slug === "merge-pdf");
    const seo = getToolSeo("merge-pdf");

    expect(tool).toBeDefined();
    expect(seo).toBeDefined();
    if (!tool || !seo) {
      return;
    }

    const jsonLd = buildToolJsonLd({
      canonical: "http://localhost:3000/tools/merge-pdf",
      seo,
      tool,
    });
    const serialized = serializeJsonLd(jsonLd);

    expect(serialized).toContain("FAQPage");
    expect(serialized).toContain("BreadcrumbList");
    expect(serialized).toContain("WebApplication");
    expect(serializeJsonLd({ html: "</script>" })).toContain("\\u003c/script>");
    expect(getToolHref("merge-pdf")).toBe("/tools/merge-pdf");
    expect(getWorkspaceHref("merge-pdf")).toBe("/workspace#merge-pdf");
  });

  it("produces valid JSON-LD for the homepage without review or aggregateRating", () => {
    const serialized = serializeJsonLd(buildHomeJsonLd());
    const parsed = JSON.parse(serialized) as {
      "@context": string;
      "@graph": Array<Record<string, unknown>>;
    };

    expect(parsed["@context"]).toBe("https://schema.org");
    const types = parsed["@graph"].map((node) => node["@type"]);
    expect(types).toContain("Organization");
    expect(types).toContain("WebSite");
    expect(types).toContain("WebApplication");
    expect(serialized).not.toContain("aggregateRating");
    expect(serialized).not.toContain('"review"');
  });

  it("produces valid JSON-LD for all 43 tools with matching FAQs and browserRequirements", () => {
    for (const tool of tools) {
      const seo = getToolSeo(tool.slug);
      expect(seo).toBeDefined();
      if (!seo) continue;

      const serialized = serializeJsonLd(
        buildToolJsonLd({
          canonical: `https://pdfforge.cv/tools/${tool.slug}`,
          seo,
          tool,
        }),
      );
      const parsed = JSON.parse(serialized) as {
        "@context": string;
        "@graph": Array<Record<string, unknown>>;
      };

      expect(parsed["@context"]).toBe("https://schema.org");
      const webApp = parsed["@graph"].find(
        (node) => node["@type"] === "WebApplication",
      );
      expect(webApp).toBeDefined();
      expect(webApp?.applicationCategory).toBe("UtilitiesApplication");
      expect(webApp?.operatingSystem).toBe("Any");
      expect(typeof webApp?.browserRequirements).toBe("string");
      expect((webApp?.offers as Record<string, unknown>)?.price).toBe("0");

      const faqPage = parsed["@graph"].find(
        (node) => node["@type"] === "FAQPage",
      );
      const mainEntity = faqPage?.mainEntity as Array<{
        name: string;
        acceptedAnswer: { text: string };
      }>;
      expect(mainEntity).toHaveLength(seo.faqs.length);
      for (let i = 0; i < seo.faqs.length; i++) {
        expect(mainEntity[i].name).toBe(seo.faqs[i].question);
        expect(mainEntity[i].acceptedAnswer.text).toBe(seo.faqs[i].answer);
      }

      expect(serialized).not.toContain("aggregateRating");
      expect(serialized).not.toContain('"review"');
    }
  });

  it("includes 3 guides with 800+ words and valid Article/FAQPage JSON-LD", () => {
    expect(guides).toHaveLength(3);

    for (const guide of guides) {
      expect(countGuideWords(guide), guide.slug).toBeGreaterThanOrEqual(800);
      expect(guide.faqs.length).toBeGreaterThanOrEqual(3);

      const serialized = serializeJsonLd(
        buildGuideJsonLd({
          canonical: `https://pdfforge.cv/guides/${guide.slug}`,
          guide,
        }),
      );
      const parsed = JSON.parse(serialized) as {
        "@context": string;
        "@graph": Array<Record<string, unknown>>;
      };

      expect(parsed["@context"]).toBe("https://schema.org");
      const types = parsed["@graph"].map((node) => node["@type"]);
      expect(types).toContain("Article");
      expect(types).toContain("BreadcrumbList");
      expect(types).toContain("FAQPage");
    }
  });
});
