"use client";

import { ArrowRight, ChevronDown, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";

import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { ToolIconBadge } from "@/components/tools/tool-icon-badge";
import { getTool } from "@/config/tools";
import { clearToolFiles, stageToolFiles } from "@/lib/files/tool-file-handoff";
import { getFilePreflight } from "@/lib/performance/preflight";
import { getWorkspaceHref } from "@/lib/privacy/tool-location";
import {
  smartAcceptedTypes,
  suggestTools,
} from "@/lib/tools/smart-tool-suggestions";

export function SmartToolFinder() {
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2.5 px-2 py-1">
        <Sparkles
          aria-hidden="true"
          className="text-primary mt-0.5 size-5 shrink-0"
        />
        <div>
          <h2 className="text-sm font-semibold text-zinc-950">
            Smart tool suggestions
          </h2>
          <p className="mt-1 text-sm leading-6 text-zinc-600">
            Choose PDFs, images, or Office documents. We check file properties
            locally and suggest compatible tools.
          </p>
        </div>
      </div>
      <FileUploader
        acceptedTypes={smartAcceptedTypes}
        allowPasswordProtected
        multiple
        renderReadyContent={(files, rejectedCount) => (
          <Suggestions files={files} rejectedCount={rejectedCount} />
        )}
        tone="soft"
      />
    </div>
  );
}

export function SmartToolFinderPanel() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <section className="border-border min-w-0 rounded-2xl border bg-white p-3 shadow-2xs sm:p-5">
      <button
        aria-controls={panelId}
        aria-expanded={open}
        className="focus-visible:outline-primary flex min-h-11 w-full flex-wrap items-center gap-2 rounded-lg text-left focus-visible:outline-2 sm:flex-nowrap"
        onClick={() => setOpen(!open)}
        type="button"
      >
        <span className="bg-brand-tint text-primary grid size-10 shrink-0 place-items-center rounded-xl">
          <Sparkles aria-hidden="true" className="size-5" />
        </span>
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <span className="block text-base font-semibold text-zinc-950">
            Help me choose a tool
          </span>
          <span className="mt-1 block text-sm text-zinc-600">
            Get recommendations based on your files.
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`size-5 shrink-0 text-zinc-500 ${open ? "rotate-180" : ""}`}
        />
      </button>
      <div id={panelId} hidden={!open}>
        {open ? (
          <div className="border-border mt-4 border-t pt-4">
            <SmartToolFinder />
          </div>
        ) : null}
      </div>
    </section>
  );
}

function Suggestions({
  files,
  rejectedCount,
}: {
  files: LocalUploadedFile[];
  rejectedCount: number;
}) {
  const router = useRouter();
  const openingRef = useRef(false);
  const [openingSlug, setOpeningSlug] = useState("");
  const [error, setError] = useState("");
  const result = suggestTools(
    files.map((entry) => ({
      file: entry.file,
      pageCount: entry.pageCount,
      isPasswordProtected: entry.isPasswordProtected,
      imageCount: getFilePreflight(entry.file)?.imageCount,
    })),
  );

  function openTool(slug: string) {
    if (
      openingRef.current ||
      !result.suggestions.some((item) => item.slug === slug) ||
      !getTool(slug)
    )
      return;
    openingRef.current = true;
    setOpeningSlug(slug);
    setError("");
    stageToolFiles(
      slug,
      files.map((entry) => entry.file),
    );
    try {
      router.push(getWorkspaceHref(slug));
    } catch {
      clearToolFiles();
      openingRef.current = false;
      setOpeningSlug("");
      setError("Could not open the tool. Please try again.");
    }
  }

  return (
    <section
      aria-label="Suggested PDF tools"
      className="border-border mt-4 rounded-xl border bg-zinc-50 p-4"
    >
      <h3 className="text-base font-semibold text-zinc-950">Suggested tools</h3>
      {result.message ? (
        <p className="mt-2 text-sm leading-6 text-zinc-700">{result.message}</p>
      ) : (
        <>
          <p className="mt-1 text-sm leading-6 text-zinc-600">
            Based on file properties, not the meaning of the document. Choose
            what you want to do.
          </p>
          {rejectedCount > 0 ? (
            <p className="mt-2 text-sm font-medium text-amber-900">
              Only the {files.length} accepted{" "}
              {files.length === 1 ? "file" : "files"} will be passed to the
              tool. Rejected files are not included.
            </p>
          ) : null}
          <ul className="mt-3 grid gap-2">
            {result.suggestions.map(({ slug, reason }) => {
              const tool = getTool(slug);
              if (!tool) return null;
              return (
                <li key={slug}>
                  <button
                    className="group focus-visible:outline-primary flex min-h-14 w-full items-center gap-3 rounded-lg border border-zinc-200 bg-white p-3 text-left hover:border-red-300 hover:bg-red-50/30 focus-visible:outline-2 disabled:cursor-wait disabled:opacity-60"
                    disabled={Boolean(openingSlug)}
                    onClick={() => openTool(slug)}
                    type="button"
                  >
                    <ToolIconBadge compact slug={slug} />
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <span className="block text-sm font-semibold text-zinc-950">
                        {openingSlug === slug
                          ? `Opening ${tool.title}…`
                          : tool.title}
                      </span>
                      <span className="mt-1 block text-xs leading-5 text-zinc-600">
                        {reason}
                      </span>
                    </span>
                    <ArrowRight
                      aria-hidden="true"
                      className="text-primary size-4 shrink-0"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {error ? (
        <p className="mt-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
