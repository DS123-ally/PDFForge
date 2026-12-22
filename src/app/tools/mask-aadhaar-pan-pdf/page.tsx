import { headers } from "next/headers";
import Link from "next/link";

import { PageShell } from "@/components/layout/page-shell";
import { ToolSeoSections } from "@/components/tools/tool-seo-sections";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import { aadhaarPanPath, aadhaarPanSeo } from "@/config/aadhaar-pan";
import { getTool } from "@/config/tools";
import { createPageMetadata } from "@/lib/seo/metadata";

export const metadata = createPageMetadata({
  title: aadhaarPanSeo.pageTitle,
  description: aadhaarPanSeo.metaDescription,
  path: aadhaarPanPath,
});

export default async function AadhaarPanPage() {
  const tool = getTool("find-redact-pii")!;
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <PageShell footer="compact">
      <main
        className="relative overflow-hidden px-5 py-8 sm:px-8 sm:py-12"
        id="main-content"
      >
        <div className="mx-auto max-w-5xl">
          <nav
            aria-label="Breadcrumb"
            className="border-border/80 inline-flex items-center rounded-full border bg-white/90 px-3.5 py-1 text-xs text-zinc-500 shadow-2xs"
          >
            <ol className="flex flex-wrap items-center gap-1.5">
              <li>
                <Link href="/">Home</Link>
              </li>
              <li aria-hidden="true">/</li>
              <li>
                <Link href="/tools">Tools</Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page">Mask Aadhaar and PAN</li>
            </ol>
          </nav>
          <h1 className="mt-6 text-3xl font-normal tracking-tight text-zinc-950 sm:text-4xl">
            Mask Aadhaar and PAN in a PDF
          </h1>
          <p className="mt-2 max-w-3xl text-base leading-7 text-zinc-700">
            {aadhaarPanSeo.intro}
          </p>
          <div className="border-border/90 mt-8 rounded-3xl border bg-white p-5 shadow-xs sm:p-8">
            <ToolWorkspace tool={tool} />
          </div>
          <ToolSeoSections
            canonicalPath={aadhaarPanPath}
            nonce={nonce}
            seo={aadhaarPanSeo}
            tool={tool}
          />
        </div>
      </main>
    </PageShell>
  );
}
