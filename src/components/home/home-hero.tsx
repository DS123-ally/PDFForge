"use client";

import {
  ArrowRight,
  Cpu,
  LockKeyhole,
  ShieldCheck,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  SourceDocuments,
  MergedDocument,
} from "@/components/home/merge-preview";
import { HomeFormats } from "@/components/home/home-formats";
import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { InstallPwaButton } from "@/components/pwa/install-pwa-button";
import { toolIcons } from "@/components/tools/tool-icons";
import { getTool, mainTools } from "@/config/tools";
import { getWorkspaceHref } from "@/lib/privacy/tool-location";
import { clearToolFiles, stageToolFiles } from "@/lib/files/tool-file-handoff";
import { cn } from "@/lib/utils";

const quickTools = [
  {
    slug: "merge-pdf",
    label: "Merge PDF",
  },
  {
    slug: "compress-pdf",
    label: "Compress",
  },
  {
    slug: "split-pdf",
    label: "Split PDF",
  },
  {
    slug: "password-protect-pdf",
    label: "Protect & Lock",
  },
  {
    slug: "images-to-pdf",
    label: "Images to PDF",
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
    desc: "Render PDFs in your browser",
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
    <section className="bg-background px-4 pt-8 pb-16 sm:px-8 sm:pt-16 sm:pb-20 lg:pt-20">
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

      <div className="mx-auto max-w-3xl text-center sm:mt-6">
        <h1 className="text-[2rem] leading-9 font-normal tracking-[-0.035em] text-balance text-zinc-950 sm:text-6xl sm:leading-[1.05] md:text-7xl">
          Free PDF tools that run on your device.{" "}
          <span className="font-editorial block font-normal text-zinc-500 italic sm:mt-1">
            No uploads.
          </span>
        </h1>
      </div>

      <div className="mx-auto mt-7 grid max-w-7xl items-center gap-x-4 sm:mt-10 lg:grid-cols-[minmax(0,1fr)_clamp(36rem,52vw,42rem)_minmax(0,1fr)] xl:gap-x-8">
        <SourceDocuments />

        <div className="mx-auto w-full max-w-2xl min-w-0 rounded-3xl border border-zinc-200 bg-white p-2 shadow-[0_3px_6px_-4px_#18181b1a,0_18px_45px_-24px_#18181b33] sm:p-3">
          <div
            aria-label="Choose a tool for your files"
            className={cn(
              "flex min-w-0 scroll-pr-4 items-center gap-1 overflow-x-auto overscroll-x-contain p-1 sm:justify-between",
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
            {quickTools.map(({ slug, label }) => {
              const Icon = toolIcons[slug];
              return (
                <button
                  aria-pressed={activeTab === slug}
                  className={cn(
                    "focus-visible:outline-primary inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl px-3 text-xs font-semibold whitespace-nowrap focus-visible:outline-2 disabled:cursor-wait disabled:opacity-60",
                    activeTab === slug
                      ? "bg-foreground text-white"
                      : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950",
                  )}
                  disabled={opening}
                  key={slug}
                  onClick={() => setActiveTab(slug)}
                  type="button"
                >
                  <Icon aria-hidden="true" className="size-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-2" id="drop-files">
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
        </div>

        <MergedDocument />
      </div>

      <div className="mx-auto mt-5 flex max-w-2xl flex-wrap items-center justify-center gap-3 sm:gap-4">
        <InstallPwaButton />
        <a
          className="focus-visible:outline-primary inline-flex min-h-11 items-center gap-1.5 rounded-sm text-sm font-medium text-zinc-600 hover:text-zinc-950 hover:underline focus-visible:outline-2"
          href="#main-tools"
        >
          Explore {mainTools.length} main tools
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </a>
      </div>

      <div className="mx-auto max-w-6xl">
        <section
          aria-labelledby="trust-pillars-title"
          className="mt-12 sm:mt-16"
        >
          <h2 className="sr-only" id="trust-pillars-title">
            Core privacy and performance guarantees
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {trustPillars.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  className="border-border/80 flex items-start gap-3.5 rounded-2xl border bg-white p-4"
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
        </section>

        <HomeFormats />
      </div>
    </section>
  );
}
