import type { Metadata } from "next";
import Link from "next/link";

import { ContentPage } from "@/components/layout/content-page";
import { createPageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = createPageMetadata({
  title: "Privacy Policy: Zero-Upload PDF Processing",
  description:
    "See how PDFForge processes PDFs locally in your browser with zero file uploads, no accounts, no tracking cookies, and automatic memory cleanup.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <ContentPage
      breadcrumb={{ name: "Privacy policy", path: "/privacy" }}
      eyebrow="Privacy policy"
      intro="PDFForge's standard tools process documents locally. Optional Chat with PDF sends selected document text and your question through PDFForge to the AI provider you choose. This policy describes the product behaviour as of 22 November 2026."
      title="Your PDF files stay on this device"
    >
      <section>
        <h2 className="text-2xl font-bold text-zinc-950">
          What we do not collect
        </h2>
        <ul className="mt-4 list-disc space-y-2 pl-6">
          <li>PDF files, images, generated downloads, or ZIP archives.</li>
          <li>
            Camera frames, OCR text, or gallery photos used by Scan Document.
          </li>
          <li>
            Document text, thumbnails, metadata, filenames, or passwords from
            the local PDF tools. Chat with PDF sends selected text and source
            filenames only when you ask a question, as described below.
          </li>
          <li>
            Accounts, profiles, cookies for tracking, or payment information.
          </li>
          <li>
            Analytics events, advertising identifiers, or error reports that
            contain file content.
          </li>
        </ul>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-zinc-950">
          Optional Chat with PDF
        </h2>
        <p className="mt-4">
          <Link href="/ai-tools/chat-with-pdf">Chat with PDF</Link> extracts
          selectable text in your browser. When you ask a question, selected
          text excerpts, source filenames and page numbers, your question,
          recent chat turns, and the API key you entered pass through a PDFForge
          server request to your selected AI provider. The original PDF bytes
          are not sent. The application does not store or log these requests or
          answers. Your selected provider processes this data under its own
          terms and privacy policy. Answers may omit content outside the
          selected excerpts.
        </p>
        <p className="mt-4">
          You can use Google Gemini, OpenAI, Anthropic, or a custom
          OpenAI-compatible endpoint at a public HTTPS address. You choose the
          model ID; availability, usage charges, and limits depend on your
          provider account. Only use a custom endpoint you trust with the text
          and key you send.
        </p>
        <p className="mt-4">
          Your connection stays in this tab unless you choose to remember this
          connection. That option stores the provider, model, custom endpoint
          when applicable, and API key unencrypted in browser localStorage until
          you remove the connection or clear browser data. Do not use it on a
          shared device.
        </p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-zinc-950">
          Anonymous usage and speed measurements
        </h2>
        <p className="mt-4">
          On our Vercel-hosted site, we measure aggregate visitor counts, page
          views, and browser speed using Vercel Web Analytics and Speed
          Insights. Page locations are reduced to allowlisted public page
          categories, without URL queries or hashes. Measurements also include
          general browser and device information. We do not send custom events
          for file selection, processing, uploads, or downloads. These
          measurements never include document bytes, document text, filenames,
          passwords, or generated files. Vercel also measures ordinary hosting
          requests, response times, and errors. Web Analytics does not use
          tracking cookies or identify visitors across days.
        </p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-zinc-950">
          How processing works
        </h2>
        <p className="mt-4">
          Tools run inside this browser tab and a same-origin Web Worker. Files
          are read with the browser File API, processed in memory, and saved
          through a local download. There is no PDF upload API and no
          server-side document store. Chat with PDF uses the separate text-only
          request described above.
        </p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-zinc-950">
          Temporary browser data
        </h2>
        <p className="mt-4">
          Find a tool remembers the names of the last three tools you opened in
          this browser. This list stays on your device. Clearing site data
          removes it.
        </p>
        <p className="mt-4">
          Previews use short-lived object URLs. Those URLs, worker jobs, and
          in-memory buffers are released when you clear files, finish or cancel
          a job, leave the page, or close the tab. IndexedDB, localStorage, and
          sessionStorage are not used for documents. If you opt in on PDF
          Workflows, this browser may store step settings only (never PDFs,
          filenames, or passwords) under a non-document localStorage key. Chat
          with PDF can store your AI connection settings and API key when you
          choose to remember the connection. The service worker may cache the
          public app shell, build-verified app assets and the English OCR or
          Office layout software you select. Office files and any fonts you
          provide for a conversion stay in memory. Pinning a favorite tool saves
          only its public tool name on this device. Unpin tools to remove those
          favorites. Editing undo and redo history stays in memory and is
          cleared with the document.
        </p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-zinc-950">
          Service worker cache
        </h2>
        <p className="mt-4">
          PDFForge never caches uploaded documents, generated files, extracted
          text, passwords, or PDF/ZIP responses. Navigations are fetched from
          the network when available. If the network is unavailable, the
          precached shell and <Link href="/offline">offline page</Link> can
          still load. Use Prepare offline in Privacy and offline checks to save
          the complete workspace assets. Select English OCR or Office layout if
          you need those features offline. Check saved assets before
          disconnecting because the browser can clear its storage.
        </p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-zinc-950">Hosting and logs</h2>
        <p className="mt-4">
          Indexed tool pages use paths such as `/tools/merge-pdf`, so a host can
          log which public tool you opened. Document bytes are still never
          uploaded. Use `/workspace#merge-pdf` when you want the tool name to
          stay in the URL hash, which browsers do not send to the host. PDFForge
          application code does not log filenames, document text, metadata, or
          passwords. The Chat with PDF request passes through the host but is
          not logged by PDFForge application code.
        </p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-zinc-950">
          Camera and on-device OCR
        </h2>
        <p className="mt-4">
          Scan Document may open the camera only after you click Open Camera,
          and only in a secure context (HTTPS or localhost). Video tracks stop
          when you cancel, hide the tab, leave the page, or finish. Gallery
          photos, warped pages, and OCR text stay in memory. OCR models are
          loaded from this site on demand and are not precached by the service
          worker. There is no cloud OCR. Camera permission is limited to this
          origin; microphone remains disabled.
        </p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-zinc-950">
          Local document hashes
        </h2>
        <p className="mt-4">
          Document Integrity fingerprints files with Web Crypto in this tab
          (SHA-256 or SHA-512). Compare and Verify Hash only show whether two
          digests match. Hashes you copy stay in your clipboard. PDFForge does
          not upload files or hashes and does not store them after you leave the
          page.
        </p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-zinc-950">Browser extensions</h2>
        <p className="mt-4">
          A per-request Content-Security-Policy nonce blocks page scripts that
          are not issued by PDFForge. If an extension still injects
          extension-scheme resources, PDFForge shows a warning. Use a clean
          browser profile without extensions for sensitive files.
        </p>
      </section>
    </ContentPage>
  );
}
