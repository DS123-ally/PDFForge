import type { Metadata } from "next";
import Link from "next/link";

import { ContentPage } from "@/components/layout/content-page";

export const metadata: Metadata = {
  title: "Privacy policy for local PDF processing",
  description:
    "How PDFForge processes PDFs locally, what is never collected, and how temporary browser data is cleared.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <ContentPage
      eyebrow="Privacy policy"
      intro="PDFForge processes documents locally. Document bytes, extracted text, metadata, filenames, and passwords stay on your device. This policy describes the product behaviour as of 30 October 2026."
      title="Your files stay on this device"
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
          <li>Document text, thumbnails, metadata, filenames, or passwords.</li>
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
          through a local download. There is no document upload API and no
          server-side document store.
        </p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-zinc-950">
          Temporary browser data
        </h2>
        <p className="mt-4">
          Previews use short-lived object URLs. Those URLs, worker jobs, and
          in-memory buffers are released when you clear files, finish or cancel
          a job, leave the page, or close the tab. IndexedDB, localStorage, and
          sessionStorage are not used for documents. If you opt in on Private
          Recipes, this browser may store step settings only (never PDFs,
          filenames, or passwords) under a non-document localStorage key. The
          service worker may cache the public app shell, build-verified app
          assets and explicitly selected English OCR assets only.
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
          the complete workspace assets and optional English OCR. Check saved
          assets before disconnecting; browser storage can be cleared or
          evicted.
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
          passwords.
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
