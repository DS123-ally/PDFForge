import Link from "next/link";

import { JsonLd } from "@/components/seo/json-ld";
import { ToolCard } from "@/components/tools/tool-card";
import { GlassPanel } from "@/components/ui/glass-panel";
import { guides } from "@/config/guides";
import { absoluteUrl } from "@/config/site";
import { getToolPrivacy } from "@/config/tool-privacy";
import type { ToolDefinition } from "@/config/tools";
import type { ToolSeoContent } from "@/config/tool-seo";
import { getRelatedTools } from "@/config/tool-seo";
import { buildToolJsonLd } from "@/lib/seo/json-ld";

type ContextualLink = {
  href: string;
  label: string;
};

function getContextualGuideLinks(slug: string): ContextualLink[] {
  const links: ContextualLink[] = [];

  if (
    [
      "redact-pdf",
      "find-redact-pii",
      "privacy-risk-scanner",
      "privacy-inspector",
      "remove-metadata",
      "password-protect-pdf",
      "document-packet",
      "compare-pdf",
    ].includes(slug)
  ) {
    links.push(
      { href: "/for/law-firms", label: "PDF workflows for law firms" },
      { href: "/for/hr", label: "PDF workflows for HR teams" },
    );
  }

  if (
    [
      "gst-invoice",
      "id-card-sheet",
      "fill-pdf-forms",
      "pdf-to-excel",
      "excel-to-pdf",
      "merge-pdf",
      "compress-pdf",
      "split-pdf",
    ].includes(slug)
  ) {
    links.push({ href: "/for/ca-firms", label: "PDF workflows for CA firms" });
  }

  if (
    [
      "merge-pdf",
      "compress-pdf",
      "split-pdf",
      "organize-pdf",
      "pdf-to-word",
      "word-to-pdf",
    ].includes(slug)
  ) {
    links.push(
      {
        href: "/compare/ilovepdf",
        label: "Compare PDFForge vs iLovePDF (no upload)",
      },
      {
        href: "/compare/smallpdf",
        label: "Compare PDFForge vs Smallpdf (local processing)",
      },
    );
  } else if (
    [
      "redact-pdf",
      "find-redact-pii",
      "privacy-risk-scanner",
      "remove-metadata",
      "password-protect-pdf",
      "fill-pdf-forms",
      "annotate-pdf",
    ].includes(slug)
  ) {
    links.push({
      href: "/compare/adobe",
      label: "Compare PDFForge vs Adobe Acrobat online",
    });
  }

  return links;
}

export function ToolSeoSections({
  nonce,
  seo,
  tool,
  canonicalPath,
}: {
  nonce?: string;
  seo: ToolSeoContent;
  tool: ToolDefinition;
  canonicalPath?: string;
}) {
  const related = getRelatedTools(tool.slug);
  const privacy = getToolPrivacy(tool.slug);
  const canonical = absoluteUrl(canonicalPath ?? `/tools/${tool.slug}`);
  const guideLinks = getContextualGuideLinks(tool.slug);
  const matchingGuides = guides.filter(
    (guide) =>
      guide.primaryTool.href === `/tools/${tool.slug}` ||
      guide.relatedTools.some((link) => link.href === `/tools/${tool.slug}`),
  );
  const relatedGuides = matchingGuides.length
    ? matchingGuides
    : guides.filter(
        (guide) => guide.slug === "how-to-remove-metadata-from-pdf",
      );

  return (
    <div className="mt-12 space-y-8 text-base leading-7 text-zinc-700">
      <JsonLd data={buildToolJsonLd({ canonical, seo, tool })} nonce={nonce} />

      <GlassPanel>
        <p className="text-xs font-medium tracking-wide text-zinc-500">
          How it works
        </p>
        <h2 className="mt-3 text-2xl font-bold text-zinc-950">
          How {tool.title} works
        </h2>
        <p className="mt-4 max-w-3xl leading-7 text-zinc-600">{seo.intro}</p>
      </GlassPanel>

      <GlassPanel>
        <p className="text-xs font-medium tracking-wide text-zinc-500">
          Guided steps
        </p>
        <h2 className="mt-3 text-2xl font-bold text-zinc-950">
          How to use {tool.title}
        </h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2">
          {seo.steps.map((step, index) => (
            <li
              className="flex min-w-0 flex-col gap-3 rounded-2xl border border-white/70 bg-white/40 p-4 backdrop-blur-md sm:flex-row"
              key={step}
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-red-600 text-sm font-bold text-white">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1 pt-1.5 leading-7 break-words text-zinc-700">
                {step}
              </span>
            </li>
          ))}
        </ol>
      </GlassPanel>

      {privacy ? (
        <GlassPanel>
          <p className="text-xs font-medium tracking-wide text-zinc-500">
            In this tab
          </p>
          <h2 className="mt-3 text-2xl font-bold text-zinc-950">
            What stays in this browser
          </h2>
          <p className="mt-4 max-w-3xl leading-7 text-zinc-600">
            The file stays in this tab.
          </p>
          <dl className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/70 bg-white/40 p-4">
              <dt className="font-bold text-zinc-950">What this tool reads</dt>
              <dd className="mt-2 leading-7 text-zinc-700">{privacy.reads}</dd>
            </div>
            <div className="rounded-2xl border border-white/70 bg-white/40 p-4">
              <dt className="font-bold text-zinc-950">
                What the download contains
              </dt>
              <dd className="mt-2 leading-7 text-zinc-700">{privacy.writes}</dd>
            </div>
          </dl>
        </GlassPanel>
      ) : null}

      <GlassPanel>
        <p className="text-xs font-medium tracking-wide text-zinc-500">
          Questions
        </p>
        <h2 className="mt-3 text-2xl font-bold text-zinc-950">
          {tool.title} FAQs
        </h2>
        <div className="mt-6 space-y-3">
          {seo.faqs.map((faq) => (
            <details
              className="group rounded-2xl border border-white/70 bg-white/35 p-4 backdrop-blur-md open:bg-white/55"
              key={faq.question}
            >
              <summary className="cursor-pointer list-none font-bold text-zinc-950 marker:content-none [&::-webkit-details-marker]:hidden">
                <span className="flex items-start justify-between gap-4">
                  {faq.question}
                  <span
                    aria-hidden="true"
                    className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-white/80 bg-white/70 text-lg leading-none text-red-600 transition group-open:rotate-45"
                  >
                    +
                  </span>
                </span>
              </summary>
              <p className="mt-3 pr-11 leading-7 text-zinc-700">{faq.answer}</p>
            </details>
          ))}
        </div>
      </GlassPanel>

      {relatedGuides.length > 0 ? (
        <GlassPanel>
          <h2 className="text-2xl font-bold text-zinc-950">
            Practical guides for {tool.title}
          </h2>
          <ul className="mt-5 space-y-5">
            {relatedGuides.map((guide) => (
              <li key={guide.slug}>
                <Link
                  className="font-semibold text-red-700 hover:underline"
                  href={`/guides/${guide.slug}`}
                >
                  {guide.title}
                </Link>
                <p className="mt-1 text-sm leading-6 text-zinc-600">
                  {guide.metaDescription}
                </p>
              </li>
            ))}
          </ul>
        </GlassPanel>
      ) : null}

      {related.length > 0 ? (
        <GlassPanel>
          <p className="text-xs font-medium tracking-wide text-zinc-500">
            Continue locally
          </p>
          <h2 className="mt-3 text-2xl font-bold text-zinc-950">
            Related tools
          </h2>
          <p className="mt-3 max-w-2xl leading-7 text-zinc-600">
            Stay in the browser with these nearby PDFForge tools.
          </p>
          <ul className="mt-6 grid gap-4 sm:grid-cols-3">
            {related.map((relatedTool) => (
              <li key={relatedTool.slug}>
                <ToolCard
                  className="h-full border-white/70 bg-white/40 hover:bg-white/70"
                  tool={relatedTool}
                />
              </li>
            ))}
          </ul>
          <p className="mt-5 text-sm">
            <Link
              className="font-semibold text-red-700 hover:underline"
              href="/tools"
            >
              Browse all 42 local PDF tools
            </Link>
          </p>
          {guideLinks.length > 0 ? (
            <div className="mt-5 border-t border-white/60 pt-5">
              <h3 className="text-sm font-semibold text-zinc-900">
                Team guides and zero-upload comparisons
              </h3>
              <ul className="mt-2.5 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                {guideLinks.map((guide) => (
                  <li key={guide.href}>
                    <Link
                      className="font-medium text-zinc-700 underline decoration-zinc-300 underline-offset-4 hover:text-red-700 hover:decoration-red-300"
                      href={guide.href}
                    >
                      {guide.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </GlassPanel>
      ) : null}
    </div>
  );
}
