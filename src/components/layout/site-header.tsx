"use client";
import { ChristmasAccent } from "./christmas-top";
import christmasStyles from "./christmas-top.module.css";

import { ArrowRight, Menu, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type MouseEvent } from "react";

import { BrandMark } from "@/components/layout/brand-mark";
import { usePwaInstall } from "@/components/pwa/pwa-install-provider";
import { CommandPalette } from "@/components/tools/command-palette";
import { ToolDirectoryLink } from "@/components/tools/tool-directory-link";
import { buttonStyles } from "@/components/ui/button";
import { tools } from "@/config/tools";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/tools#main-tools", label: "Main tools" },
  { href: "/tools#advanced-tools", label: "Advanced tools" },
  { href: "/ai-tools/chat-with-pdf", label: "AI Tools" },
  { href: "/workspace#private-recipes", label: "Workflows" },
];

export function Brand() {
  return (
    <Link
      className="focus-visible:outline-primary inline-flex items-center gap-2.5 rounded-full font-semibold tracking-tight transition-opacity hover:opacity-90 focus-visible:outline-2"
      href="/"
    >
      <span className={christmasStyles.logo}>
        <BrandMark className="size-8" />
        <ChristmasAccent kind="hat" />
      </span>
      <div className="flex flex-col">
        <span className="text-sm font-bold tracking-tight text-zinc-950 sm:text-base">
          PDFForge
        </span>
      </div>
    </Link>
  );
}

export function SiteHeader() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [githubStars, setGithubStars] = useState<number | null>(null);
  const { canInstall, installed, install } = usePwaInstall();

  useEffect(() => {
    const controller = new AbortController();
    let lastRequestAt = 0;

    async function refreshGithubStars() {
      if (Date.now() - lastRequestAt < 1000) return;
      lastRequestAt = Date.now();

      try {
        const response = await fetch("/api/github-stars", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("GitHub star count unavailable");
        const data: unknown = await response.json();
        if (
          typeof data === "object" &&
          data !== null &&
          "count" in data &&
          typeof data.count === "number" &&
          Number.isFinite(data.count)
        ) {
          setGithubStars(data.count);
        }
      } catch {
        // Do not display an invented count when GitHub is unavailable.
      }
    }

    function refreshWhenVisible() {
      if (document.visibilityState === "visible") {
        void refreshGithubStars();
      }
    }

    void refreshGithubStars();
    window.addEventListener("focus", refreshGithubStars);
    document.addEventListener("visibilitychange", refreshWhenVisible);

    return () => {
      controller.abort();
      window.removeEventListener("focus", refreshGithubStars);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, []);

  function openHub(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    delete document.documentElement.dataset.workspaceTool;
    if (window.location.pathname === "/workspace") {
      event.preventDefault();
      window.history.pushState(null, "", "/workspace");
      window.dispatchEvent(new Event("hashchange"));
    }
  }

  return (
    <header className="relative z-50 w-full px-3 py-3 sm:px-6 md:sticky md:top-0">
      <div
        className={`border-border/80 mx-auto flex max-w-6xl min-w-0 flex-wrap items-center justify-between gap-2 rounded-3xl border bg-white/85 px-3 py-2 shadow-xs backdrop-blur-md sm:px-4 ${christmasStyles.navbar}`}
      >
        <ChristmasAccent kind="lights" />
        <div className="flex shrink-0 items-center gap-3">
          <Brand />
        </div>

        <nav
          aria-label="Main navigation"
          className="hidden min-w-0 flex-1 flex-wrap items-center justify-center gap-1 xl:flex"
        >
          {navItems.map((item) => (
            <ToolDirectoryLink
              className="focus-visible:outline-primary inline-flex min-h-8 flex-wrap items-center gap-2 rounded-full px-3 py-1 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2"
              href={item.href}
              key={item.href}
              onClick={() => setOpen(false)}
            >
              {item.label}
            </ToolDirectoryLink>
          ))}
          <ToolDirectoryLink
            className="focus-visible:outline-primary inline-flex h-8 items-center rounded-full px-3 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2"
            href="/tools"
          >
            All tools
          </ToolDirectoryLink>
        </nav>

        <div className="flex max-w-full min-w-0 shrink-0 flex-wrap items-center justify-end gap-2">
          <CommandPalette />
          <Link
            className={cn(
              buttonStyles("primary", "sm"),
              "px-3.5 text-xs shadow-xs",
            )}
            href="/workspace"
            onClick={openHub}
          >
            <span>Workspace</span>
            <ArrowRight className="hidden size-3 sm:block" />
          </Link>
          <a
            aria-label={
              githubStars === null
                ? "Star PDFForge on GitHub"
                : `Star PDFForge on GitHub; ${githubStars} stars`
            }
            className="inline-flex h-9 shrink-0 items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            href="https://github.com/DS123-ally/PDFForge"
            rel="noreferrer"
            target="_blank"
            title="Star PDFForge on GitHub"
          >
            <svg
              aria-hidden="true"
              className="size-4 fill-current"
              viewBox="0 0 24 24"
            >
              <path d="M12 .297a12 12 0 0 0-3.797 23.39c.6.11.82-.26.82-.577v-2.234c-3.338.726-4.043-1.416-4.043-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.09-.745.083-.73.083-.73 1.205.084 1.84 1.237 1.84 1.237 1.07 1.835 2.807 1.305 3.493.998.108-.776.418-1.306.762-1.607-2.665-.304-5.467-1.333-5.467-5.93 0-1.31.468-2.38 1.235-3.22-.124-.303-.535-1.523.117-3.176 0 0 1.008-.322 3.3 1.23a11.5 11.5 0 0 1 6.004 0c2.29-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.873.12 3.176.77.84 1.233 1.91 1.233 3.22 0 4.61-2.807 5.623-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .32.216.694.825.576A12.002 12.002 0 0 0 12 .297Z" />
            </svg>
            <span>Star</span>
            {githubStars !== null ? (
              <span
                aria-live="polite"
                className="border-l border-white/25 pl-2.5 text-zinc-200 tabular-nums"
              >
                {githubStars.toLocaleString()}
              </span>
            ) : null}
          </a>

          <button
            aria-controls="mobile-navigation"
            aria-expanded={open}
            aria-label={open ? "Close navigation" : "Open navigation"}
            className="border-border focus-visible:outline-primary inline-flex size-9 shrink-0 items-center justify-center rounded-full border bg-white text-zinc-700 hover:bg-zinc-50 focus-visible:outline-2 xl:hidden"
            onClick={() => setOpen((prev) => !prev)}
            type="button"
          >
            {open ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        </div>
      </div>

      {open ? (
        <nav
          aria-label="Mobile navigation"
          className="border-border/80 animate-in fade-in slide-in-from-top-2 mx-auto mt-2 max-w-6xl rounded-2xl border bg-white/95 p-4 shadow-lg backdrop-blur-md duration-150 xl:hidden"
          id="mobile-navigation"
        >
          <div className="border-border flex items-center justify-between border-b pb-3 text-xs text-zinc-500">
            <span>Navigation</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-600" />
              Local processing
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1 pt-3">
            {navItems.map((item) => (
              <ToolDirectoryLink
                className="flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
                href={item.href}
                key={item.href}
                onClick={() => setOpen(false)}
              >
                {item.label}
              </ToolDirectoryLink>
            ))}
            <ToolDirectoryLink
              className="flex items-center rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
              href="/tools"
              onClick={() => setOpen(false)}
            >
              All tools ({tools.length})
            </ToolDirectoryLink>
            <Link
              className="flex items-center rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
              href="/offline#install"
              onClick={(event) => {
                setOpen(false);
                if (
                  canInstall &&
                  !installed &&
                  event.button === 0 &&
                  !event.metaKey &&
                  !event.ctrlKey &&
                  !event.shiftKey &&
                  !event.altKey
                ) {
                  event.preventDefault();
                  void install().then((result) => {
                    if (result === "unavailable" || result === "error") {
                      router.push("/offline#install");
                    }
                  });
                }
              }}
            >
              {installed ? "Offline setup" : "Install PDFForge"}
            </Link>
            <Link
              className="text-primary flex items-center rounded-lg px-3 py-2 text-sm font-medium hover:bg-red-50"
              href="/workspace"
              onClick={(event) => {
                openHub(event);
                setOpen(false);
              }}
            >
              Open Workspace →
            </Link>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
