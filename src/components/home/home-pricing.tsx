import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import Link from "next/link";

import { buttonStyles } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const included = [
  "Document operations run in this browser",
  "No document upload API",
  "No account creation or credit card needed",
  "No watermarks added to downloaded files",
  "Multi-step PDF workflows",
  "No daily document limit",
  "Temporary file data cleared when the session ends",
  "Cached tools can work offline after setup",
];

export function HomePricing() {
  return (
    <section
      aria-labelledby="pricing-title"
      className="border-border/80 border-t bg-zinc-50/50 px-5 py-20 sm:px-8 sm:py-24"
    >
      <div className="mx-auto grid max-w-6xl min-w-0 grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center">
        <div className="min-w-0">
          <div className="border-border inline-flex max-w-full flex-wrap items-center gap-2 rounded-full border bg-white px-3 py-1 text-xs font-medium text-zinc-700 shadow-2xs">
            <ShieldCheck className="size-3.5 text-emerald-600" />
            <span>Open & Transparent</span>
          </div>

          <h2
            className="font-editorial text-foreground mt-3 text-[clamp(2rem,4vw,3rem)] leading-[1.12] font-medium tracking-[-0.035em]"
            id="pricing-title"
          >
            Free to use today.
            <span className="block text-zinc-600">No account needed.</span>
          </h2>
          <p className="mt-4 text-base leading-7 text-zinc-600">
            PDFForge processes documents in your browser and has no server-side
            document store. Core tools are available without an account.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              className={cn(buttonStyles("primary", "lg"), "shadow-sm")}
              href="/workspace"
            >
              <span>Launch Workspace</span>
              <ArrowRight className="size-4" />
            </Link>
            <Link className={buttonStyles("secondary", "lg")} href="/about">
              <span>How It Works</span>
            </Link>
          </div>
        </div>

        {/* Pricing / Trust Card */}
        <div className="border-border min-w-0 rounded-3xl border bg-white p-4 shadow-lg ring-1 ring-black/[0.03] sm:p-9">
          <div className="border-border/80 flex flex-wrap items-center justify-between gap-4 border-b pb-6">
            <div>
              <span className="text-sm font-semibold text-zinc-600">
                Current access
              </span>
              <h3 className="text-3xl font-bold tracking-tight text-zinc-950">
                Free tools
              </h3>
            </div>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              No account required
            </span>
          </div>

          <p className="mt-5 text-sm text-zinc-600">
            Current browser-based document tools include:
          </p>

          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {included.map((item) => (
              <li
                className="flex items-start gap-2.5 text-sm font-medium [overflow-wrap:anywhere] text-zinc-800"
                key={item}
              >
                <Check
                  aria-hidden="true"
                  className="mt-0.5 size-3.5 shrink-0 text-emerald-600"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="border-border/80 mt-8 flex flex-wrap items-center justify-between gap-2 border-t pt-6 text-xs text-zinc-500">
            <span>Client RAM based</span>
            <span className="font-mono text-xs text-zinc-600">
              WASM + AES-256 + PDF-LIB
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
