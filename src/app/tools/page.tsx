import type { Metadata } from "next";
import { MessageSquareText } from "lucide-react";
import Link from "next/link";

import { PageShell } from "@/components/layout/page-shell";
import { ToolDirectory } from "@/components/tools/tool-directory";
import { EditorialTitle } from "@/components/ui/editorial-title";
import { mainTools, advancedTools } from "@/config/tools";
import { createPageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = createPageMetadata({
  title: "All 42 Free Local PDF Tools (No Upload)",
  description:
    "Browse all 42 free browser-based PDF tools to merge, split, compress, convert, and redact PDFs—processed locally on your device, no upload or account.",
  path: "/tools",
});

export default function ToolsPage() {
  return (
    <PageShell
      footer="compact"
      breadcrumb={{ name: "All PDF tools", path: "/tools" }}
    >
      <main className="px-5 py-14 sm:px-8 sm:py-20" id="main-content">
        <div className="mx-auto max-w-7xl">
          <p className="text-xs font-medium tracking-wide text-zinc-500">
            Private browser tools
          </p>
          <h1 className="mt-3 text-4xl font-normal tracking-tight sm:text-5xl">
            <EditorialTitle>All PDF tools</EditorialTitle>
          </h1>
          <p className="mt-4 max-w-2xl text-lg leading-8 text-zinc-600">
            {mainTools.length} main tools for everyday tasks, plus{" "}
            {advancedTools.length} advanced tools to explore. Your files stay on
            your device, with no account to create.
          </p>
          <div className="mt-10">
            <ToolDirectory />
          </div>
          <section
            aria-labelledby="ai-tools-title"
            className="mt-12 scroll-mt-28"
            id="ai-tools"
          >
            <h2
              className="text-2xl font-semibold tracking-tight"
              id="ai-tools-title"
            >
              AI Tools
            </h2>
            <p className="mt-2 text-zinc-600">
              Ask questions about PDF text with your choice of AI provider,
              model, and API key. AI requests send selected excerpts to that
              provider.
            </p>
            <Link
              className="mt-6 flex max-w-sm items-center gap-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs transition-colors hover:border-red-300 hover:text-red-700"
              href="/ai-tools/chat-with-pdf"
            >
              <MessageSquareText
                aria-hidden="true"
                className="size-8 shrink-0"
              />
              <span>
                <strong className="block">Chat with PDF</strong>
                <span className="text-sm text-zinc-600">
                  Upload PDFs and ask questions about them.
                </span>
              </span>
            </Link>
          </section>
        </div>
      </main>
    </PageShell>
  );
}
