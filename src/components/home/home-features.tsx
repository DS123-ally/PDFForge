import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { SectionHeading } from "@/components/home/section-heading";
import { ToolCard } from "@/components/tools/tool-card";
import { BetaBadge } from "@/components/ui/beta-badge";
import { advancedTools, mainTools } from "@/config/tools";

export function HomeFeatures() {
  return (
    <section
      aria-labelledby="tools-title"
      className="border-border/80 border-t bg-zinc-50/50 px-5 py-20 sm:px-8 sm:py-24"
    >
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow="Main tools"
          id="tools-title"
          title={`${mainTools.length} tools for everyday PDF work`}
        >
          Merge, split, organize, and protect your PDFs. Choose a tool to get
          started, with no account and no document uploads.
        </SectionHeading>

        <ul className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {mainTools.map((tool) => (
            <li className="grid min-w-0" key={tool.slug}>
              <ToolCard tool={tool} />
            </li>
          ))}
        </ul>

        <div className="mt-8 flex flex-col gap-6 rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="text-xl font-semibold tracking-tight text-zinc-950">
                Need more? Explore advanced tools.
              </h3>
              <BetaBadge />
            </div>
            <p className="mt-2 text-base leading-7 text-zinc-600">
              Explore {advancedTools.length} beta tools for Office conversion,
              OCR, redaction, and workflows. Available to try while we refine
              the experience.
            </p>
          </div>
          <Link
            className="focus-visible:outline-primary inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-zinc-300 px-5 py-3 text-sm font-semibold text-zinc-900 hover:bg-zinc-50 focus-visible:outline-2"
            href="/tools#advanced-tools"
          >
            Browse advanced tools{" "}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
