import type { Metadata } from "next";
import Link from "next/link";

import { PageShell } from "@/components/layout/page-shell";
import { ChatWithPdf } from "@/components/tools/chat-with-pdf";
import { EditorialTitle } from "@/components/ui/editorial-title";
import { createPageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = createPageMetadata({
  title: "Chat with PDF Free Using Your Own AI Key",
  description:
    "Ask questions about up to 10 PDFs, copy answers, and jump to cited pages using your own AI model and API key—your PDF file stays on your device.",
  path: "/ai-tools/chat-with-pdf",
});

export default function ChatWithPdfPage() {
  return (
    <PageShell
      footer="compact"
      breadcrumb={{ name: "Chat with PDF", path: "/ai-tools/chat-with-pdf" }}
    >
      <main
        className="mx-auto w-full max-w-[76rem] px-4 pt-4 pb-6 sm:px-8 sm:pt-5 sm:pb-8"
        id="main-content"
      >
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-x-2 text-xs leading-5 text-zinc-600"
        >
          <Link className="hover:text-red-700" href="/">
            Home
          </Link>
          <span aria-hidden="true"> / </span>
          <Link className="hover:text-red-700" href="/tools#ai-tools">
            AI Tools
          </Link>
          <span aria-hidden="true"> / </span>
          <span aria-current="page" className="font-semibold text-zinc-950">
            Chat with PDF
          </span>
        </nav>
        <h1 className="mt-2 text-3xl font-normal tracking-tight sm:text-4xl">
          <EditorialTitle>Chat with PDF</EditorialTitle>
        </h1>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-600 sm:text-base">
          Ask questions about up to 10 PDFs and open the pages cited in each
          answer.
        </p>
        <ChatWithPdf />
      </main>
    </PageShell>
  );
}
