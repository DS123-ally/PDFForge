import type { Metadata } from "next";
import { ArrowRight, BookOpen } from "lucide-react";
import Link from "next/link";

import { PageShell } from "@/components/layout/page-shell";
import { EditorialTitle } from "@/components/ui/editorial-title";
import { guides } from "@/config/guides";
import { createPageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = createPageMetadata({
  title: "PDF Privacy & Redaction Guides (No Upload)",
  description:
    "Practical step-by-step guides on stripping PDF metadata, permanently redacting sensitive text, and masking Aadhaar and PAN numbers locally in your browser.",
  path: "/guides",
});

export default function GuidesPage() {
  return (
    <PageShell breadcrumb={{ name: "PDF guides", path: "/guides" }}>
      <main className="px-5 py-14 sm:px-8 sm:py-20" id="main-content">
        <div className="mx-auto max-w-5xl">
          <nav
            aria-label="Breadcrumb"
            className="mb-5 flex items-center gap-2 text-sm text-zinc-500"
          >
            <Link className="hover:text-zinc-900" href="/">
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="font-medium text-zinc-800">
              Guides
            </span>
          </nav>

          <p className="flex items-center gap-2 text-xs font-medium tracking-wide text-zinc-500">
            <BookOpen aria-hidden="true" className="size-4" />
            Practical PDF guides
          </p>
          <h1 className="mt-3 text-4xl font-normal tracking-tight sm:text-5xl">
            <EditorialTitle>PDF privacy & workflow guides</EditorialTitle>
          </h1>
          <p className="mt-4 max-w-2xl text-lg leading-8 text-zinc-600">
            Step-by-step instructions for cleaning, redacting, and preparing
            sensitive PDFs locally in your browser—with no file uploads or
            accounts.
          </p>

          <ul className="mt-10 grid gap-6 md:grid-cols-3">
            {guides.map((guide) => (
              <li className="flex" key={guide.slug}>
                <article className="flex w-full flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xs transition-colors hover:border-zinc-300">
                  <div>
                    <p className="text-xs font-medium text-zinc-500">
                      {guide.readingTime}
                    </p>
                    <h2 className="mt-2 text-xl font-semibold tracking-tight text-zinc-950">
                      <Link
                        className="hover:text-red-700"
                        href={`/guides/${guide.slug}`}
                      >
                        {guide.title}
                      </Link>
                    </h2>
                    <p className="mt-3 text-sm leading-6 text-zinc-600">
                      {guide.metaDescription}
                    </p>
                  </div>
                  <div className="mt-6 border-t border-zinc-100 pt-4">
                    <Link
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-700 hover:underline"
                      href={`/guides/${guide.slug}`}
                    >
                      Read guide
                      <ArrowRight aria-hidden="true" className="size-3.5" />
                    </Link>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        </div>
      </main>
    </PageShell>
  );
}
