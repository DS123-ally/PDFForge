import { absoluteUrl, siteName } from "@/config/site";
import type { GuideArticle } from "@/config/guides";
import type { ToolDefinition } from "@/config/tools";
import type { ToolSeoContent } from "@/config/tool-seo";

const BROWSER_REQUIREMENTS =
  "Requires JavaScript and WebAssembly in a modern browser (Chrome, Edge, Firefox, or Safari)";

export function serializeJsonLd(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export function buildHomeJsonLd() {
  const homeUrl = absoluteUrl("/");
  const origin = new URL(homeUrl).origin;
  const orgId = `${origin}/#organization`;
  const websiteId = `${origin}/#website`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": orgId,
        name: siteName,
        url: origin,
        logo: `${origin}/icons/icon-512.png`,
        email: "PdfForge.Support@gmail.com",
      },
      {
        "@type": "WebSite",
        "@id": websiteId,
        name: siteName,
        url: origin,
        description:
          "Free PDF tools to merge, split, organize, compress, and protect PDFs in your browser without uploading files.",
        publisher: {
          "@id": orgId,
        },
      },
      {
        "@type": "WebApplication",
        name: siteName,
        url: homeUrl,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Any",
        browserRequirements: BROWSER_REQUIREMENTS,
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD",
        },
        description:
          "Free, privacy-first browser PDF toolkit with 42 tools processed locally on your device.",
        publisher: {
          "@id": orgId,
        },
      },
    ],
  };
}

export function buildToolJsonLd({
  canonical,
  seo,
  tool,
}: {
  canonical: string;
  seo: ToolSeoContent;
  tool: ToolDefinition;
}) {
  const origin = new URL(canonical).origin;
  const name =
    seo.slug === "mask-aadhaar-pan-pdf"
      ? "Mask Aadhaar and PAN in a PDF"
      : tool.title;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        name: `PDFForge ${name}`,
        url: canonical,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Any",
        browserRequirements: BROWSER_REQUIREMENTS,
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD",
        },
        description: seo.metaDescription,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: origin,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "All tools",
            item: `${origin}/tools`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name,
            item: canonical,
          },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: seo.faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: faq.answer,
          },
        })),
      },
    ],
  };
}

export function buildGuideJsonLd({
  canonical,
  guide,
}: {
  canonical: string;
  guide: GuideArticle;
}) {
  const origin = new URL(canonical).origin;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        headline: guide.title,
        description: guide.metaDescription,
        url: canonical,
        datePublished: guide.publishedAt,
        dateModified: guide.updatedAt,
        author: {
          "@type": "Organization",
          name: siteName,
          url: origin,
        },
        publisher: {
          "@type": "Organization",
          name: siteName,
          url: origin,
          logo: {
            "@type": "ImageObject",
            url: `${origin}/icons/icon-512.png`,
          },
        },
        mainEntityOfPage: {
          "@type": "WebPage",
          "@id": canonical,
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: origin,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Guides",
            item: `${origin}/guides`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: guide.title,
            item: canonical,
          },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: guide.faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: faq.answer,
          },
        })),
      },
    ],
  };
}
