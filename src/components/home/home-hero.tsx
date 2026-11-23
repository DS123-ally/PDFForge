"use client";

import {
  ArrowRight,
  Cpu,
  HardDriveDownload,
  LockKeyhole,
  ShieldCheck,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { HomeFormats } from "@/components/home/home-formats";
import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { InstallPwaButton } from "@/components/pwa/install-pwa-button";
import { buttonStyles } from "@/components/ui/button";
import { getTool, mainTools } from "@/config/tools";
import { getWorkspaceHref } from "@/lib/privacy/tool-location";
import { clearToolFiles, stageToolFiles } from "@/lib/files/tool-file-handoff";
import { cn } from "@/lib/utils";

const quickTools = [
  {
    slug: "merge-pdf",
    label: "Merge PDF",
    badge: "Most Popular",
  },
  {
    slug: "compress-pdf",
    label: "Compress",
    badge: "Fast",
  },
  {
    slug: "split-pdf",
    label: "Split PDF",
    badge: "Organize",
  },
  {
    slug: "password-protect-pdf",
    label: "Protect & Lock",
    badge: "AES-256",
  },
  {
    slug: "images-to-pdf",
    label: "Images to PDF",
    badge: "Convert",
  },
] as const;

const trustPillars = [
  {
    icon: ShieldCheck,
    label: "Local Processing",
    desc: "Document work runs in your browser",
  },
  {
    icon: Cpu,
    label: "WebAssembly Engine",
    desc: "Blazing fast client-side PDF rendering",
  },
  {
    icon: LockKeyhole,
    label: "AES-256 PDF protection",
    desc: "Protect supported PDFs with a password",
  },
  {
    icon: WifiOff,
    label: "Offline After Setup",
    desc: "Cached tools can work without a connection",
  },
];

export function HomeHero() {
  const [activeTab, setActiveTab] = useState("merge-pdf");
  const [opening, setOpening] = useState(false);
  const [navigationError, setNavigationError] = useState("");
  const [moreToolsToRight, setMoreToolsToRight] = useState(false);
  const toolRow = useRef<HTMLDivElement>(null);
  const navigating = useRef(false);
  const router = useRouter();
  const selectedTool = getTool(activeTab) ?? mainTools[0];

  useEffect(() => {
    const row = toolRow.current;
    const lastTool = row?.lastElementChild;
    if (!row || !lastTool) return;

    const observer = new IntersectionObserver(
      ([entry]) => setMoreToolsToRight(entry.intersectionRatio < 1),
      { root: row, rootMargin: "0px 1px 0px 0px", threshold: 1 },
    );
    observer.observe(lastTool);
    return () => observer.disconnect();
  }, []);

  const openSelectedTool = useCallback(
    (files: LocalUploadedFile[]) => {
      if (!files.length || navigating.current) return;
      navigating.current = true;
      setOpening(true);
      setNavigationError("");
      stageToolFiles(
        activeTab,
        files.map((entry) => entry.file),
      );
      try {
        router.push(getWorkspaceHref(activeTab));
      } catch {
        clearToolFiles();
        navigating.current = false;
        setOpening(false);
        setNavigationError(
          "The workspace could not open. Select your files again to retry.",
        );
      }
    },
    [activeTab, router],
  );

  return (
    <section className="bg-background relative overflow-hidden px-5 pt-4 pb-20 sm:px-8 sm:pt-16">
      <div className="relative mx-auto max-w-6xl">
        {/* Eyebrow badge */}
        <div className="hidden justify-center sm:flex">
          <Link
            className="group border-border/80 inline-flex items-center gap-2 rounded-full border bg-white px-3.5 py-1 text-xs font-medium text-zinc-800 shadow-2xs transition-all hover:border-zinc-300 hover:shadow-xs"
            href="/workspace"
          >
            <span className="flex size-2 animate-pulse rounded-full bg-emerald-500" />
            <span className="text-zinc-600">Private Studio</span>
            <span className="text-zinc-300">•</span>
            <span className="font-semibold text-zinc-950">
              Local Document Processing
            </span>
            <ArrowRight className="size-3 text-zinc-400 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        {/* Hero Title */}
        <div className="mx-auto max-w-3xl text-center sm:mt-6">
          <h1 className="text-[2rem] leading-9 font-semibold tracking-[-0.035em] text-balance text-zinc-950 sm:text-6xl sm:leading-[1.05] md:text-7xl">
            Merge, organize, and protect{" "}
            <span className="block font-normal text-zinc-500 sm:mt-1">
              on your device.
            </span>
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-base leading-6 text-zinc-600 sm:mt-6 sm:text-lg sm:leading-7">
            Everyday PDF tools that work in your browser.
            <span className="hidden sm:inline">
              {" "}
              Combine files, arrange pages, and protect your PDFs without
              uploading your documents.
            </span>
          </p>

          {/* Action buttons */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:mt-8 sm:gap-3">
            <Link
              className={cn(
                buttonStyles("primary", "lg"),
                "shadow-sm max-sm:min-h-11 max-sm:px-3 max-sm:py-2 max-sm:text-sm",
              )}
              href="/workspace"
            >
              <span>Open Workspace</span>
              <ArrowRight className="hidden size-4 sm:block" />
            </Link>
            <div className="hidden sm:contents">
              <InstallPwaButton />
            </div>
            <a
              className={cn(
                buttonStyles("secondary", "lg"),
                "max-sm:min-h-11 max-sm:px-3 max-sm:py-2 max-sm:text-sm",
              )}
              href="#main-tools"
            >
              Explore {mainTools.length} main tools
            </a>
          </div>
        </div>

        {/* Reframe Studio Canvas / Interactive Dropzone Box */}
        <div className="home-uploader border-border/90 relative mx-auto mt-4 max-w-4xl rounded-3xl border border-t-white bg-white p-3 sm:mt-14 sm:p-5">
          {/* Top Canvas Bar */}
          <div className="border-border/70 flex flex-wrap items-center justify-between gap-3 border-b pb-3">
            <div
              aria-label="Choose a tool for your files"
              className={cn(
                "flex w-full min-w-0 scroll-pr-6 items-center gap-2 overflow-x-auto overscroll-x-contain p-1.5",
                moreToolsToRight && "home-tool-row-fade",
              )}
              onFocus={(event) => {
                if (event.target.matches(":focus-visible")) {
                  event.target.scrollIntoView({
                    block: "nearest",
                    inline: "nearest",
                  });
                }
              }}
              ref={toolRow}
              role="group"
            >
              {quickTools.map((tool) => (
                <button
                  aria-pressed={activeTab === tool.slug}
                  className={cn(
                    "inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium whitespace-nowrap transition-none disabled:cursor-wait disabled:opacity-60",
                    activeTab === tool.slug
                      ? "bg-zinc-900 text-white shadow-2xs brightness-150 motion-safe:transition-[filter] motion-safe:duration-150 motion-safe:ease-out"
                      : "bg-zinc-100/80 text-zinc-600 hover:bg-zinc-200/80 hover:text-zinc-900",
                  )}
                  disabled={opening}
                  key={tool.slug}
                  onClick={() => setActiveTab(tool.slug)}
                  type="button"
                >
                  <span>{tool.label}</span>
                </button>
              ))}
            </div>

            <div className="hidden items-center gap-2 text-xs font-medium text-emerald-700 sm:flex">
              <span className="size-2 animate-pulse rounded-full bg-emerald-500" />
              <span>Local engine ready</span>
            </div>
          </div>

          {/* Center Dropzone */}
          <div className="mt-3 sm:mt-4" id="drop-files">
            <p className="mb-2 text-sm leading-5 text-zinc-600 sm:mb-3 sm:leading-6">
              Select files to open {selectedTool.title} in the workspace.{" "}
              {selectedTool.acceptsMultiple
                ? "You can choose multiple files."
                : "Choose one file for this tool."}
            </p>
            <FileUploader
              acceptedTypes={selectedTool.acceptedFileTypes}
              key={activeTab}
              multiple={selectedTool.acceptsMultiple}
              onReady={openSelectedTool}
              tone="soft"
            />
            {opening ? (
              <p className="mt-3 text-sm text-zinc-600" role="status">
                Opening {selectedTool.title} with your files...
              </p>
            ) : null}
            {navigationError ? (
              <p className="mt-3 text-sm text-red-700" role="alert">
                {navigationError}
              </p>
            ) : null}
          </div>

          {/* Canvas Footer Telemetry Strip */}
          <div className="border-border/70 mt-4 grid grid-cols-2 gap-3 border-t pt-4 text-xs text-zinc-500 sm:grid-cols-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-emerald-600" />
              <span>Local Sandbox</span>
            </div>
            <div className="flex items-center gap-2">
              <Cpu className="size-4 text-zinc-700" />
              <span>WASM Pipeline</span>
            </div>
            <div className="flex items-center gap-2">
              <LockKeyhole className="size-4 text-zinc-700" />
              <span>AES-256 Crypto</span>
            </div>
            <div className="flex items-center gap-2">
              <HardDriveDownload className="size-4 text-zinc-700" />
              <span>Instant Download</span>
            </div>
          </div>
        </div>

        {/* Reframe Trust / Feature Grid Bar */}
        <div className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {trustPillars.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                className="border-border/80 flex items-start gap-3.5 rounded-2xl border bg-white/70 p-4 shadow-2xs backdrop-blur-xs transition-colors hover:border-zinc-300"
                key={pillar.label}
              >
                <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-zinc-100 text-zinc-900">
                  <Icon className="size-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-950">
                    {pillar.label}
                  </h3>
                  <p className="mt-0.5 text-xs leading-5 text-zinc-500">
                    {pillar.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <HomeFormats />
      </div>
    </section>
  );
}
