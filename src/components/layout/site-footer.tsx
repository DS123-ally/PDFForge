import {
  SeasonalFooter,
  ChristmasWordmarkDecorations,
} from "./christmas-footer";
import christmasStyles from "./christmas-footer.module.css";
import { WinterFooterScene } from "./winter-footer-scene";
import { Mail, ShieldCheck } from "lucide-react";
import Link from "next/link";

import { BrandMark } from "@/components/layout/brand-mark";
import { CopySupportEmail } from "@/components/layout/copy-support-email";
import { SupportCoffeeLink } from "@/components/layout/support-coffee-link";
import { ToolDirectoryLink } from "@/components/tools/tool-directory-link";
import { comparisons } from "@/config/comparisons";
import { industries } from "@/config/industries";
import { tools } from "@/config/tools";

const linkClassName =
  "hover:text-primary focus-visible:outline-primary inline-flex min-h-11 max-w-full items-center rounded-sm py-2 text-sm leading-6 text-zinc-600 underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-4";

const supportEmail = "PdfForge.Support@gmail.com";
const supportHref = `mailto:${supportEmail}?subject=PDFForge%20support`;

const footerGroups = [
  {
    title: "Product",
    links: [
      { href: "/workspace", label: "Workspace" },
      { href: "/tools", label: `All tools (${tools.length})` },
      { href: "/workspace#private-recipes", label: "PDF Workflows" },
      { href: "/guides", label: "PDF guides" },
      { href: "/about", label: "How it works" },
      { href: "/offline", label: "Install & offline use" },
    ],
  },
  {
    title: "For teams",
    links: industries.map((page) => ({
      href: `/for/${page.slug}`,
      label: page.navLabel === "HR" ? "HR teams" : page.navLabel,
    })),
  },
  {
    title: "Compare",
    links: comparisons.map((page) => ({
      href: `/compare/${page.slug}`,
      label: `PDFForge vs ${page.product}`,
    })),
  },
];

export function SiteFooter({
  variant = "full",
}: {
  variant?: "full" | "compact" | "home";
}) {
  if (variant === "compact") {
    return (
      <footer className="border-border border-t bg-white" data-footer="compact">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 px-5 py-2 sm:px-8">
          <p className="text-xs leading-6 text-zinc-500 sm:text-sm">
            © {new Date().getFullYear()} PDFForge.
          </p>
          <nav
            aria-label="Footer"
            className="flex flex-wrap items-center gap-x-5"
          >
            <Link className={linkClassName} href="/about" prefetch={false}>
              About
            </Link>
            <Link className={linkClassName} href="/privacy" prefetch={false}>
              Privacy
            </Link>
            <SupportCoffeeLink className="text-xs" />
            <div className="flex max-w-full min-w-0 flex-wrap items-center gap-x-3">
              <a
                className={linkClassName}
                href={supportHref}
                title={supportEmail}
              >
                Email support
              </a>
              <CopySupportEmail
                address={supportEmail}
                className={linkClassName}
              />
            </div>
          </nav>
        </div>
        <WinterFooterScene />
      </footer>
    );
  }

  const isHome = variant === "home";

  return (
    <SeasonalFooter home={isHome}>
      <div className="mx-auto max-w-6xl px-5 pt-12 pb-6 sm:px-8 sm:pt-14">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] lg:gap-14">
          <div className="min-w-0">
            <Link
              aria-label="PDFForge home"
              className="focus-visible:outline-primary inline-flex min-h-11 max-w-full flex-wrap items-center gap-3 rounded-lg text-xl font-bold tracking-tight text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-4"
              href="/"
              prefetch={false}
            >
              <BrandMark className="size-10 shrink-0" />
              <span>PDFForge</span>
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-7 text-zinc-600">
              Everyday PDF tools for merging, editing, converting, and
              protecting your documents.
            </p>
            <div className="mt-5 flex max-w-sm items-start gap-2.5 rounded-xl bg-zinc-50 px-3.5 py-3 text-sm leading-6 text-zinc-700">
              <ShieldCheck
                aria-hidden="true"
                className="mt-0.5 size-5 shrink-0 text-emerald-700"
              />
              <span>Your documents stay on your device.</span>
            </div>
            <section aria-labelledby="footer-support" className="mt-6">
              <h2
                className="text-sm font-semibold text-zinc-950"
                id="footer-support"
              >
                Email support
              </h2>
              <p className="mt-1 max-w-sm text-sm leading-6 text-zinc-600">
                Tell us which tool you’re using and what you need help with.
              </p>
              <a
                className={`${linkClassName} gap-2 underline`}
                href={supportHref}
              >
                <Mail aria-hidden="true" className="size-4 shrink-0" />
                <span className="break-all">{supportEmail}</span>
              </a>
            </section>
            <SupportCoffeeLink className="mt-4 min-h-11" />
          </div>

          <nav
            aria-label="Footer"
            className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-x-6 gap-y-8"
          >
            {footerGroups.map((group) => (
              <div
                className="min-w-0 last:col-span-full sm:last:col-span-1"
                key={group.title}
              >
                <h2 className="text-sm font-semibold text-zinc-950">
                  {group.title}
                </h2>
                <ul className="mt-3">
                  {group.links.map((link) => (
                    <li key={link.href}>
                      <ToolDirectoryLink
                        className={linkClassName}
                        href={link.href}
                        prefetch={false}
                      >
                        {link.label}
                      </ToolDirectoryLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="border-border mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t pt-5 text-sm leading-6 text-zinc-600">
          <p>© {new Date().getFullYear()} PDFForge.</p>
          <Link className={linkClassName} href="/privacy" prefetch={false}>
            Privacy notice
          </Link>
        </div>
      </div>
      {isHome && (
        <div
          aria-hidden="true"
          className={`pointer-events-none mt-8 select-none sm:mt-12 ${christmasStyles.wordmark}`}
        >
          <p className={christmasStyles.greeting}>
            🎄 Merry Christmas from PDFForge
          </p>
          <svg
            className="block h-auto w-full"
            focusable="false"
            viewBox="0 0 1440 250"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <linearGradient
                id="pdfforge-footer-gradient"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0" stopColor="#a1a1aa" />
                <stop offset="0.6" stopColor="#d4d4d8" />
                <stop offset="1" stopColor="#fafafa" />
              </linearGradient>
            </defs>
            <text
              x="720"
              y="280"
              fill="url(#pdfforge-footer-gradient)"
              fontFamily="Inter, Arial, sans-serif"
              fontSize="320"
              fontWeight="600"
              lengthAdjust="spacingAndGlyphs"
              textAnchor="middle"
              textLength="1400"
            >
              PDFFORGE
            </text>
            <ChristmasWordmarkDecorations />
          </svg>
        </div>
      )}
      <WinterFooterScene />
    </SeasonalFooter>
  );
}
