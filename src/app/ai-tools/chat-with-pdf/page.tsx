import type { Metadata } from "next";
import Link from "next/link";

import { PageShell } from "@/components/layout/page-shell";
import { ChatWithPdf } from "@/components/tools/chat-with-pdf";

export const metadata: Metadata = {
  title: "Chat with PDF",
  description:
    "Ask questions about PDF text with your choice of AI provider, model, and API key.",
  robots: { index: false, follow: false },
};

export default function ChatWithPdfPage() {
  return (
    <PageShell footer="compact">
      <main
        className="mx-auto max-w-7xl px-5 py-6 sm:px-8 sm:py-8"
        id="main-content"
      >
        <nav aria-label="Breadcrumb" className="text-sm text-zinc-600">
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
        <h1 className="mt-5 text-3xl font-bold tracking-tight sm:text-4xl">
          Chat with PDF
        </h1>
        <p className="mt-2 max-w-3xl text-zinc-600">
          Upload up to 10 PDFs, then ask questions about their selectable text.
        </p>
        <ChatWithPdf />
      </main>
    </PageShell>
  );
}
