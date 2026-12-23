"use client";

import {
  ArrowRight,
  Cpu,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  SourceDocuments,
  MergedDocument,
} from "@/components/home/merge-preview";
import { ChristmasGift } from "@/components/home/christmas-gift";
import { HomeFormats } from "@/components/home/home-formats";
import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { ChristmasAccent } from "@/components/layout/christmas-top";
import christmasStyles from "@/components/layout/christmas-top.module.css";
import { useChristmasTheme } from "@/hooks/use-christmas-theme";
import { InstallPwaButton } from "@/components/pwa/install-pwa-button";
import { SmartToolFinder } from "@/components/tools/smart-tool-finder";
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
  const christmas = useChristmasTheme();
  const [activeTab, setActiveTab] = useState("merge-pdf");
  const [smartMode, setSmartMode] = useState(false);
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
    <section
      className={`bg-background px-4 pt-8 pb-16 sm:px-8 sm:pt-12 sm:pb-20 ${christmasStyles.hero}`}
    >
      <ChristmasAccent kind="heroSnow" />
      <ChristmasGift />
      <div className="hidden justify-center sm:flex">
        <Link
          className="group border-border/80 inline-flex items-center gap-2 rounded-full border bg-white px-3.5 py-1 text-xs font-medium text-zinc-800 shadow-2xs transition-all hover:border-zinc-300 hover:shadow-xs"
          href="/workspace"
        >
          {christmas ? (
            <span aria-hidden="true">&#127876;</span>
          ) : (
            <span className="flex size-2 rounded-full bg-emerald-500" />
          )}
          <span className="text-zinc-600">
            {christmas ? "Merry Christmas" : "Private Studio"}
          </span>
          <span className="text-zinc-300">•</span>
          <span className="font-semibold text-zinc-950">
            {christmas ? "Your files stay home" : "Local Document Processing"}
          </span>
          <ArrowRight className="size-3 text-zinc-400 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>

      <div className="mx-auto max-w-4xl text-center sm:mt-6">
        <h1 className="font-editorial text-foreground text-[clamp(2.375rem,6.1vw,4.5rem)] leading-[1.04] font-medium tracking-[-0.045em] text-balance">
          Free PDF tools that run on your device. No uploads.
        </h1>
      </div>

      <div className="mx-auto mt-7 grid max-w-7xl items-center gap-x-4 sm:mt-10 lg:grid-cols-[minmax(0,1fr)_clamp(36rem,52vw,42rem)_minmax(0,1fr)] xl:gap-x-8">
        <SourceDocuments />

        <div
          className={`mx-auto w-full max-w-2xl min-w-0 rounded-3xl border border-zinc-200 bg-white p-2 shadow-[0_3px_6px_-4px_#18181b1a,0_18px_45px_-24px_#18181b33] sm:p-3 ${christmasStyles.upload}`}
        >
          <ChristmasAccent kind="uploadSnow" />
          <div
            aria-label="Choose a tool for your files"
            className={cn(
              "bg-surface-inset/60 flex min-w-0 scroll-pr-4 [scrollbar-width:none] items-center gap-1 overflow-x-auto overscroll-x-contain rounded-2xl p-1 sm:justify-between [&::-webkit-scrollbar]:hidden",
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
                  aria-pressed={!smartMode && activeTab === slug}
                  className={cn(
                    "focus-visible:outline-primary inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-transparent px-2 text-[0.8125rem] font-semibold whitespace-nowrap focus-visible:outline-2 disabled:cursor-wait disabled:opacity-60",
                    !smartMode && activeTab === slug
                      ? "border-border/80 bg-white/80 text-zinc-950 shadow-2xs"
                      : "text-zinc-600 hover:bg-white/60 hover:text-zinc-950",
                  )}
                  disabled={opening}
                  key={slug}
                  onClick={() => {
                    setSmartMode(false);
                    setActiveTab(slug);
                  }}
                  type="button"
                >
                  <Icon aria-hidden="true" className="size-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-2" id="drop-files">
            {smartMode ? (
              <SmartToolFinder />
            ) : (
              <FileUploader
                acceptedTypes={selectedTool.acceptedFileTypes}
                key={activeTab}
                multiple={selectedTool.acceptsMultiple}
                onReady={openSelectedTool}
                tone="soft"
              />
            )}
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
          <button
            aria-controls="drop-files"
            aria-expanded={smartMode}
            className="focus-visible:outline-primary text-primary mt-2 flex min-h-11 w-full min-w-0 items-center justify-center gap-2 rounded-xl px-2 text-sm font-semibold [overflow-wrap:anywhere] hover:bg-red-50 focus-visible:outline-2"
            disabled={opening}
            onClick={() => setSmartMode((value) => !value)}
            type="button"
          >
            <Sparkles aria-hidden="true" className="size-4" />
            {smartMode ? "Back to quick tools" : "Help me choose a tool"}
          </button>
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
                  className="border-border flex items-start gap-3 border-t py-5"
                  key={pillar.label}
                >
                  <div className="text-primary grid size-9 shrink-0 place-items-center rounded-xl bg-white">
                    <Icon className="size-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-950">
                      {pillar.label}
                    </h3>
                    <p className="mt-1 text-sm leading-5 text-zinc-600">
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
