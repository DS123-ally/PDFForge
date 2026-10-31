import Link from "next/link";

import { Brand } from "@/components/layout/site-header";
import { comparisons } from "@/config/comparisons";
import { industries } from "@/config/industries";
import { tools } from "@/config/tools";

export function SiteFooter() {
  return (
    <footer className="border-border/80 border-t bg-white">
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <div className="grid gap-10 md:grid-cols-4 lg:grid-cols-5">
          <div className="md:col-span-2">
            <Brand />
            <p className="mt-3 max-w-sm text-xs leading-5 text-zinc-500">
              Process, redact, convert, and protect documents with tools that
              run in your browser.
            </p>
            <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/80 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-600" />
              Local Document Processing
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold tracking-wider text-zinc-900 uppercase">
              Platform
            </h4>
            <ul className="mt-3 space-y-2 text-xs text-zinc-600">
              <li>
                <Link
                  className="hover:text-primary transition-colors"
                  href="/workspace"
                  prefetch={false}
                >
                  Workspace
                </Link>
              </li>
              <li>
                <Link
                  className="hover:text-primary transition-colors"
                  href="/tools"
                  prefetch={false}
                >
                  All Tools ({tools.length})
                </Link>
              </li>
              <li>
                <Link
                  className="hover:text-primary transition-colors"
                  href="/privacy"
                  prefetch={false}
                >
                  Privacy Architecture
                </Link>
              </li>
              <li>
                <Link
                  className="hover:text-primary transition-colors"
                  href="/about"
                  prefetch={false}
                >
                  How It Works
                </Link>
              </li>
              <li>
                <Link
                  className="hover:text-primary transition-colors"
                  href="/offline"
                  prefetch={false}
                >
                  Offline Use & PWA
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold tracking-wider text-zinc-900 uppercase">
              Comparisons
            </h4>
            <ul className="mt-3 space-y-2 text-xs text-zinc-600">
              {comparisons.map((page) => (
                <li key={page.slug}>
                  <Link
                    className="hover:text-primary transition-colors"
                    href={`/compare/${page.slug}`}
                    prefetch={false}
                  >
                    PDFForge vs {page.product}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold tracking-wider text-zinc-900 uppercase">
              Solutions
            </h4>
            <ul className="mt-3 space-y-2 text-xs text-zinc-600">
              {industries.map((page) => (
                <li key={page.slug}>
                  <Link
                    className="hover:text-primary transition-colors"
                    href={`/for/${page.slug}`}
                    prefetch={false}
                  >
                    {page.navLabel}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="border-border/80 mt-12 flex flex-col items-center justify-between gap-4 border-t pt-6 text-xs text-zinc-400 sm:flex-row">
          <p>
            © {new Date().getFullYear()} PDFForge. Built for privacy, speed, and
            safety.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              className="transition-colors hover:text-zinc-600"
              href="/privacy"
              prefetch={false}
            >
              Privacy Notice
            </Link>
            <span>•</span>
            <Link
              className="transition-colors hover:text-zinc-600"
              href="/about"
              prefetch={false}
            >
              Architecture
            </Link>
            <span>•</span>
            <span>Files stay on your device</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
