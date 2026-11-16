import type { Metadata } from "next";
import { headers } from "next/headers";
import Script from "next/script";

import { PageShell } from "@/components/layout/page-shell";
import { WorkspaceApp } from "@/components/tools/workspace-app";
import { noIndex } from "@/config/site";
import { workspaceHashCaptureScript } from "@/lib/privacy/tool-location";

export const metadata: Metadata = {
  title: "Local Workspace — PDFForge Studio",
  description:
    "Run PDFForge tools locally in your browser memory. Selected tools remain in the URL hash and are never transmitted across the network.",
  robots: noIndex,
};

export default async function WorkspacePage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <PageShell footer="compact">
      <Script
        dangerouslySetInnerHTML={{ __html: workspaceHashCaptureScript }}
        id="workspace-hash-capture"
        nonce={nonce}
        strategy="afterInteractive"
      />
      <main
        className="relative min-h-[calc(100vh-140px)] px-3 py-6 sm:px-6 sm:py-8"
        id="main-content"
      >
        <div
          aria-hidden="true"
          className="reframe-grid-bg pointer-events-none absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_80%_60%_at_50%_10%,#000_60%,transparent_100%)] opacity-40"
        />
        <div className="mx-auto max-w-[1600px]">
          <WorkspaceApp />
        </div>
      </main>
    </PageShell>
  );
}
