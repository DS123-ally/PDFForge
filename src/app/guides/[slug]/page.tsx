import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PageShell } from "@/components/layout/page-shell";
import { JsonLd } from "@/components/seo/json-ld";
import { buttonStyles } from "@/components/ui/button";
import { EditorialTitle } from "@/components/ui/editorial-title";
import { getGuide, guides } from "@/config/guides";
import { absoluteUrl, noIndex } from "@/config/site";
import { buildGuideJsonLd } from "@/lib/seo/json-ld";
import { createPageMetadata } from "@/lib/seo/metadata";

type GuidePageProps = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return guides.map((guide) => ({ slug: guide.slug }));
}

export async function generateMetadata({
  params,
}: GuidePageProps): Promise<Metadata> {
  const { slug } = await params;
  const guide = getGuide(slug);

  if (!guide) {
    return { robots: noIndex };
  }

  return createPageMetadata({
    title: guide.metaTitle,
    description: guide.metaDescription,
    path: `/guides/${guide.slug}`,
  });
}

export default async function GuideArticlePage({ params }: GuidePageProps) {
  const { slug } = await params;
  const guide = getGuide(slug);

  if (!guide) {
    notFound();
  }

  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const canonical = absoluteUrl(`/guides/${guide.slug}`);
  const otherGuides = guides.filter((entry) => entry.slug !== guide.slug);

  return (
    <PageShell>
      <JsonLd data={buildGuideJsonLd({ canonical, guide })} nonce={nonce} />
      <main className="px-5 py-14 sm:px-8 sm:py-20" id="main-content">
        <article className="mx-auto max-w-3xl">
          <nav
            aria-label="Breadcrumb"
            className="mb-5 flex flex-wrap items-center gap-2 text-sm text-zinc-500"
          >
            <Link className="hover:text-zinc-900" href="/">
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <Link className="hover:text-zinc-900" href="/guides">
              Guides
            </Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="font-medium text-zinc-800">
              {guide.title}
            </span>
          </nav>

          <header>
            <p className="text-xs font-medium tracking-wide text-zinc-500">
              {guide.readingTime} • Updated {guide.updatedAt}
            </p>
            <h1 className="mt-3 text-4xl font-normal tracking-tight text-balance sm:text-5xl">
              <EditorialTitle>{guide.title}</EditorialTitle>
            </h1>
            <p className="mt-5 text-lg leading-8 text-zinc-600">
              {guide.intro}
            </p>
          </header>

          <div className="mt-8 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-6">
            <p className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
              Recommended local tool
            </p>
            <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-zinc-950">
                  {guide.primaryTool.label}
                </h2>
                <p className="mt-1 text-sm leading-6 text-zinc-600">
                  {guide.primaryTool.description}
                </p>
              </div>
              <Link
                className={`${buttonStyles()} shrink-0`}
                href={guide.primaryTool.href}
              >
                Open tool
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
          </div>

          <div className="mt-10 space-y-10 text-base leading-7 text-zinc-700">
            {guide.sections.map((section) => (
              <section key={section.id} id={section.id}>
                <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
                  {section.heading}
                </h2>
                <div className="mt-4 space-y-4">
                  {section.paragraphs.map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))}
                </div>
              </section>
            ))}

            <section id="faq">
              <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
                Frequently asked questions
              </h2>
              <div className="mt-5 space-y-3">
                {guide.faqs.map((faq) => (
                  <details
                    className="group rounded-2xl border border-zinc-200 bg-white p-4"
                    key={faq.question}
                  >
                    <summary className="cursor-pointer list-none font-semibold text-zinc-950 marker:content-none [&::-webkit-details-marker]:hidden">
                      <span className="flex items-start justify-between gap-4">
                        {faq.question}
                        <span
                          aria-hidden="true"
                          className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-zinc-200 text-lg leading-none text-red-600 transition group-open:rotate-45"
                        >
                          +
                        </span>
                      </span>
                    </summary>
                    <p className="mt-3 pr-8 leading-7 text-zinc-600">
                      {faq.answer}
                    </p>
                  </details>
                ))}
              </div>
            </section>

            <section className="border-t border-zinc-200 pt-8">
              <h2 className="text-xl font-bold text-zinc-950">
                Related PDFForge tools
              </h2>
              <ul className="mt-4 flex flex-wrap gap-3">
                <li>
                  <Link
                    className={buttonStyles()}
                    href={guide.primaryTool.href}
                  >
                    {guide.primaryTool.label}
                  </Link>
                </li>
                {guide.relatedTools.map((tool) => (
                  <li key={tool.href}>
                    <Link
                      className={buttonStyles("secondary")}
                      href={tool.href}
                    >
                      {tool.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            {otherGuides.length > 0 ? (
              <section className="border-t border-zinc-200 pt-8">
                <h2 className="text-xl font-bold text-zinc-950">More guides</h2>
                <ul className="mt-3 space-y-2">
                  {otherGuides.map((other) => (
                    <li key={other.slug}>
                      <Link
                        className="font-medium text-red-700 hover:underline"
                        href={`/guides/${other.slug}`}
                      >
                        {other.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        </article>
      </main>
    </PageShell>
  );
}
