import type { Metadata } from "next";
import Link from "next/link";

import { PageShell } from "@/components/layout/page-shell";
import { buttonStyles } from "@/components/ui/button";
import { EditorialTitle } from "@/components/ui/editorial-title";
import { noIndex } from "@/config/site";

export const metadata: Metadata = {
  title: "Page not found",
  robots: noIndex,
};

export default function NotFound() {
  return (
    <PageShell>
      <main
        className="grid min-h-[65vh] place-items-center px-5 py-16 text-center"
        id="main-content"
      >
        <div>
          <p className="text-sm font-bold tracking-widest text-red-600 uppercase">
            404 error
          </p>
          <h1 className="mt-4 text-5xl font-normal tracking-tight">
            <EditorialTitle>That page is missing</EditorialTitle>
          </h1>
          <p className="mx-auto mt-4 max-w-lg leading-7 text-zinc-600">
            The page may have moved, or the tool may not be available yet.
          </p>
          <Link className={`${buttonStyles()} mt-7`} href="/">
            Return home
          </Link>
        </div>
      </main>
    </PageShell>
  );
}
