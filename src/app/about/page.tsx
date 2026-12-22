import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FileText } from "lucide-react";

import { PageShell } from "@/components/layout/page-shell";
import { EditorialTitle } from "@/components/ui/editorial-title";
import { createPageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = createPageMetadata({
  title: "About PDFForge: Free Local PDF Toolkit Guide",
  description:
    "Learn how PDFForge runs 42 PDF tools locally in your browser with WASM and pdf-lib, supports offline use, and keeps your documents off servers.",
  path: "/about",
});

const sections = [
  { id: "overview", title: "Overview" },
  { id: "tools", title: "What you can do" },
  { id: "how-it-works", title: "How it works" },
  { id: "privacy", title: "Privacy and AI" },
  { id: "browsers", title: "Supported browsers" },
  { id: "offline-use", title: "Offline use" },
  { id: "limitations", title: "Practical limitations" },
] as const;

const capabilities = [
  {
    title: "Organize documents",
    description:
      "Merge files, split page ranges, reorder and rotate pages, and build document packets with navigation.",
  },
  {
    title: "Edit and prepare pages",
    description:
      "Fill forms, add annotations and visual signatures, crop pages, and apply watermarks or page numbers.",
  },
  {
    title: "Convert and extract",
    description:
      "Create PDFs from images, export pages as pictures, convert supported Office formats, and extract text with optional English OCR.",
  },
  {
    title: "Protect and inspect",
    description:
      "Add password protection, unlock files with a known password, review metadata, redact selected content, and compare file fingerprints.",
  },
];

const workflow = [
  {
    title: "Choose a tool and your files",
    description:
      "Open the workspace, choose a task, and select the documents from your device.",
  },
  {
    title: "Adjust the settings and review",
    description:
      "Set page ranges, arrange files, or edit the available options. Check the preview when the tool provides one.",
  },
  {
    title: "Process and download",
    description:
      "Run the operation in your browser, then save the result to your device. Keep your original file and review the downloaded copy.",
  },
];

const limitations = [
  {
    title: "Conversion and scanned text",
    description:
      "Office conversions may change layouts or omit unsupported elements. OCR can misread scans; review names, numbers, and tables before using the result.",
  },
  {
    title: "Signatures and PDF structure",
    description:
      "Rewriting a PDF can invalidate digital signatures or lose tags and uncommon annotations. A drawn or typed signature is a visual mark, not a certificate-based digital signature.",
  },
  {
    title: "Pages saved as pictures",
    description:
      "Redaction and some compression, repair, crop, and unlock modes redraw pages as images. Selectable text, links, or interactive fields may be lost. A page-box crop can leave hidden content in the file; use the picture mode when that content must be removed.",
  },
  {
    title: "Large or damaged files",
    description:
      "Processing capacity depends on your browser and available device memory. Repair cannot recover every damaged PDF. Try smaller batches when a document is too large to process.",
  },
];

const sectionClass = "scroll-mt-28 border-b border-zinc-200/80 pb-9 sm:pb-10";
const headingClass =
  "text-xl font-semibold tracking-tight text-zinc-950 sm:text-[22px]";
const linkClass =
  "font-medium text-zinc-900 underline decoration-zinc-300 underline-offset-4 hover:text-red-700 hover:decoration-red-300 focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-600";

export default function AboutPage() {
  return (
    <PageShell breadcrumb={{ name: "About PDFForge", path: "/about" }}>
      <main className="px-4 py-6 sm:px-8 sm:py-10" id="main-content">
        <div className="mx-auto max-w-6xl">
          <nav
            aria-label="Breadcrumb"
            className="mb-5 flex items-center gap-2 text-sm text-zinc-500"
          >
            <Link className="hover:text-zinc-900" href="/">
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="text-zinc-700">
              About PDFForge
            </span>
          </nav>
          <article
            aria-labelledby="about-title"
            className="rounded-2xl border border-zinc-200 bg-white shadow-xs"
          >
            <header className="border-b border-zinc-200 px-6 py-8 sm:px-10 sm:py-10 lg:px-12">
              <p className="flex items-center gap-2 text-xs font-medium tracking-wide text-zinc-500">
                <FileText aria-hidden="true" className="size-4" />
                Product guide
              </p>
              <h1
                className="mt-4 text-3xl font-normal tracking-tight text-zinc-950 sm:text-4xl"
                id="about-title"
              >
                <EditorialTitle>About PDFForge</EditorialTitle>
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-7 text-zinc-600 sm:text-lg sm:leading-8">
                PDF tools for everyday work, with document processing on your
                device. This guide explains what PDFForge does, how to use it,
                and what to check before sharing a result.
              </p>
            </header>
            <div className="grid gap-8 px-6 py-7 sm:px-10 sm:py-10 lg:grid-cols-[180px_minmax(0,1fr)] lg:gap-12 lg:px-12">
              <aside className="min-w-0 border-b border-zinc-200 pb-6 lg:border-b-0 lg:pb-0">
                <nav aria-label="On this page" className="lg:sticky lg:top-28">
                  <p className="text-xs font-semibold tracking-wide text-zinc-500">
                    On this page
                  </p>
                  <ol className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3 lg:grid-cols-1">
                    {sections.map((section, index) => (
                      <li key={section.id}>
                        <a
                          className="flex min-h-9 items-center gap-2 rounded-md py-1.5 text-[13px] leading-5 text-zinc-600 transition-colors hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                          href={`#${section.id}`}
                        >
                          <span
                            aria-hidden="true"
                            className="text-[11px] text-zinc-400"
                          >
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          {section.title}
                        </a>
                      </li>
                    ))}
                  </ol>
                </nav>
              </aside>
              <div className="max-w-[70ch] min-w-0 space-y-9 text-base leading-7 text-zinc-600 sm:space-y-10">
                <section
                  aria-labelledby="overview-title"
                  className={sectionClass}
                  id="overview"
                >
                  <h2 className={headingClass} id="overview-title">
                    Overview
                  </h2>
                  <p className="mt-3">
                    PDFForge is a browser-based toolkit for students,
                    professionals, and small businesses working with PDFs. The
                    standard tools read and process files on your device, then
                    create a local download. There is no account to create or
                    cloud document library to manage.
                  </p>
                  <p className="mt-3">
                    The{" "}
                    <Link className={linkClass} href="/workspace">
                      workspace
                    </Link>{" "}
                    brings the tools together. Start with everyday tasks, or
                    explore advanced tools for conversion, OCR, document
                    inspection, and workflows. Each tool includes a guide to its
                    inputs, output, and limitations.
                  </p>
                </section>
                <section
                  aria-labelledby="tools-title"
                  className={sectionClass}
                  id="tools"
                >
                  <h2 className={headingClass} id="tools-title">
                    What you can do
                  </h2>
                  <p className="mt-3">
                    Choose a tool for the change you need to make.
                  </p>
                  <dl className="mt-4 divide-y divide-zinc-100">
                    {capabilities.map((item) => (
                      <div
                        className="py-4 first:pt-0 last:pb-0"
                        key={item.title}
                      >
                        <dt className="font-medium text-zinc-900">
                          {item.title}
                        </dt>
                        <dd className="mt-1">{item.description}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-5">
                    <Link className={linkClass} href="/tools">
                      Browse the complete tool directory
                    </Link>{" "}
                    for individual features and instructions.
                  </p>
                </section>
                <section
                  aria-labelledby="workflow-title"
                  className={sectionClass}
                  id="how-it-works"
                >
                  <h2 className={headingClass} id="workflow-title">
                    How it works
                  </h2>
                  <ol className="mt-5 space-y-5">
                    {workflow.map((step, index) => (
                      <li className="flex items-start gap-3" key={step.title}>
                        <span
                          className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-600"
                          aria-hidden="true"
                        >
                          {index + 1}
                        </span>
                        <div>
                          <h3 className="font-medium text-zinc-900">
                            {step.title}
                          </h3>
                          <p className="mt-1">{step.description}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
                <section
                  aria-labelledby="privacy-title"
                  className={sectionClass}
                  id="privacy"
                >
                  <h2 className={headingClass} id="privacy-title">
                    Privacy and AI
                  </h2>
                  <h3 className="mt-4 font-medium text-zinc-900">
                    Standard PDF tools
                  </h3>
                  <p className="mt-1">
                    Document processing takes place in your browser. The
                    standard tools do not upload your files to PDFForge, and
                    documents are not saved in a server library. Previews and
                    working data are held temporarily in the browser.
                  </p>
                  <div className="mt-5 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-4 sm:px-5">
                    <h3 className="font-medium text-zinc-900">
                      Optional Chat with PDF
                    </h3>
                    <p className="mt-1">
                      AI chat uses your choice of provider, model, and API key.
                      When you ask a question, selected PDF text, source
                      filenames and page numbers, your question, recent chat
                      turns, and your key pass through PDFForge to your selected
                      AI provider. The original PDF file stays on your device.
                      AI answers can be incomplete or incorrect; check them
                      against the source pages.
                    </p>
                  </div>
                  <p className="mt-4">
                    Read the{" "}
                    <Link className={linkClass} href="/privacy">
                      privacy notice
                    </Link>{" "}
                    for details about temporary data, optional key storage, and
                    hosting measurements.
                  </p>
                </section>
                <section
                  aria-labelledby="browsers-title"
                  className={sectionClass}
                  id="browsers"
                >
                  <h2 className={headingClass} id="browsers-title">
                    Supported browsers
                  </h2>
                  <dl className="mt-4 space-y-3">
                    <div>
                      <dt className="font-medium text-zinc-900">Desktop</dt>
                      <dd>
                        Current Chrome, Edge, and Firefox releases, plus Safari
                        on Mac.
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-zinc-900">Mobile</dt>
                      <dd>
                        Android Chrome and iPhone Safari. Available memory and
                        file-download behavior vary by device.
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-4">
                    Automated tests target Chromium, Firefox, and WebKit engines
                    on desktop, with Android Chrome and iPhone Safari emulation
                    for key mobile workflows. Test a download on your own device
                    before relying on it for large documents.
                  </p>
                </section>
                <section
                  aria-labelledby="offline-title"
                  className={sectionClass}
                  id="offline-use"
                >
                  <h2 className={headingClass} id="offline-title">
                    Offline use
                  </h2>
                  <p className="mt-3">
                    While connected, use Prepare offline to save the workspace
                    and its processing assets. Include the English OCR assets if
                    you need text recognition offline. Open tools through the
                    saved workspace after disconnecting.
                  </p>
                  <p className="mt-3">
                    Documents and generated files are not included in the
                    offline cache. Browser storage can be cleared or evicted, so
                    check saved assets before disconnecting. Chat with PDF
                    requires an internet connection.
                  </p>
                  <p className="mt-3">
                    <Link className={linkClass} href="/offline">
                      View installation and offline instructions
                    </Link>
                    .
                  </p>
                </section>
                <section
                  aria-labelledby="limitations-title"
                  className="scroll-mt-28"
                  id="limitations"
                >
                  <h2 className={headingClass} id="limitations-title">
                    Practical limitations
                  </h2>
                  <p className="mt-3">
                    PDF features and file structures vary. Review the tool’s
                    settings and your downloaded result before sharing or
                    printing.
                  </p>
                  <dl className="mt-5 space-y-5">
                    {limitations.map((item) => (
                      <div key={item.title}>
                        <dt className="font-medium text-zinc-900">
                          {item.title}
                        </dt>
                        <dd className="mt-1">{item.description}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-zinc-200 pt-6">
                  <Link
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                    href="/workspace"
                  >
                    Open workspace
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                  <Link className={`${linkClass} text-sm`} href="/tools">
                    Explore all tools
                  </Link>
                </div>
              </div>
            </div>
          </article>
        </div>
      </main>
    </PageShell>
  );
}
