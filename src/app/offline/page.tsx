import type { Metadata } from "next";

import { ContentPage } from "@/components/layout/content-page";
import { PrivacyDiagnosticsPanel } from "@/components/privacy/privacy-diagnostics-panel";
import { InstallApp } from "@/components/pwa/install-app";
import { noIndex } from "@/config/site";

export const metadata: Metadata = {
  title: "Offline",
  description:
    "Use PDFForge’s application shell when your network is unavailable.",
  robots: noIndex,
};

export default function OfflinePage() {
  return (
    <ContentPage
      eyebrow="Offline"
      intro="Prepare the saved workspace while connected, then check its assets before going offline. Document bytes, generated files, extracted text, passwords, and metadata are excluded from the service-worker cache."
      title="You can keep using the PDFForge shell"
    >
      <InstallApp />
      <section className="rounded-2xl border border-zinc-200 p-6">
        <h2 className="text-2xl font-bold text-zinc-950">What works offline</h2>
        <p className="mt-3">
          Prepare offline saves the public shell, the full workspace and tool
          assets, including fonts and processing workers. Select English OCR to
          read scans or Office layout to print Word, Excel and PowerPoint files
          while disconnected. Open tools through the saved workspace. Public
          tool and comparison routes are not saved as separate pages. Browser
          support and memory limits still apply.
        </p>
      </section>
      <PrivacyDiagnosticsPanel />
      <section>
        <h2 className="text-2xl font-bold text-zinc-950">
          What is never cached
        </h2>
        <ul className="mt-4 list-disc space-y-2 pl-6">
          <li>Uploaded PDFs or images</li>
          <li>Generated downloads</li>
          <li>Extracted document text</li>
          <li>Passwords</li>
          <li>Sensitive document metadata</li>
        </ul>
      </section>
    </ContentPage>
  );
}
