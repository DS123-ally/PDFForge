"use client";
import { ChristmasDownloadCelebration } from "./christmas-download-celebration";
import { useLocalOperation } from "@/hooks/use-local-operation";
import { LocalJobControls } from "@/components/tools/local-job-controls";

import { useEffect, useState } from "react";

import type { LocalUploadedFile } from "@/components/pdf/file-uploader";
import { MobileActionBar } from "@/components/tools/mobile-action-bar";
import { OutputCheckReportPanel } from "@/components/tools/output-check-report-panel";
import { Button } from "@/components/ui/button";
import { useBatchRecipeProcessor } from "@/hooks/use-batch-recipe-processor";
import { createDownload } from "@/lib/files/create-download";
import { createBatchRecipeArchive } from "@/lib/recipes/batch-recipe";
import { outputNeedsReview } from "@/lib/pdf/output-check-report";
import type { RecipeStep } from "@/lib/recipes/recipe";

export function BatchRecipeWorkspace({
  files,
  readyToRun,
  steps,
}: {
  files: readonly LocalUploadedFile[];
  readyToRun: boolean;
  steps: readonly RecipeStep[];
}) {
  const { cancel, isRunning, items, reset, start } = useBatchRecipeProcessor();
  const job = useLocalOperation(files, steps);
  const [error, setError] = useState<string | null>(null);
  const [isZipping, setIsZipping] = useState(false);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      reset();
      setError(null);
    });
    return () => {
      active = false;
    };
  }, [files, steps, reset]);

  const successes = items.filter((item) => item.status === "success");
  const unfinished = items.filter(
    (item) =>
      item.status === "error" ||
      item.status === "cancelled" ||
      item.status === "queued",
  );
  const canStart = readyToRun && !isRunning;

  function run(retryUnfinished = false) {
    if (!canStart) return;
    setError(null);
    void start(files, steps, retryUnfinished).catch((cause) =>
      setError(
        cause instanceof Error ? cause.message : "The batch could not start.",
      ),
    );
  }

  async function downloadZip() {
    setError(null);
    setIsZipping(true);
    try {
      const bytes = await job.run([], "pdf", ({ signal, report }) =>
        createBatchRecipeArchive(items, { signal, onProgress: report }),
      );
      if (!bytes) return;
      createDownload(new Blob([bytes], { type: "application/zip" }), {
        filename: "pdfforge-batch-recipes.zip",
      });
    } catch {
      setError(
        "The ZIP could not be created. Download finished PDFs individually.",
      );
    } finally {
      setIsZipping(false);
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <LocalJobControls job={job} onRetry={() => void downloadZip()} />
      <h2 className="text-lg font-black">Batch results</h2>
      <p className="mt-2 text-sm leading-6 text-zinc-600">
        Each PDF runs through the selected steps separately. Files and results
        stay in this browser tab. Merge PDFs is available in the single-output
        mode.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          className="hidden md:inline-flex"
          disabled={!canStart}
          onClick={() => run()}
          type="button"
        >
          Run batch
        </Button>
        {isRunning ? (
          <Button onClick={cancel} type="button" variant="secondary">
            Cancel batch
          </Button>
        ) : null}
        {!isRunning && unfinished.length > 0 ? (
          <Button
            disabled={!canStart}
            onClick={() => run(true)}
            type="button"
            variant="secondary"
          >
            Retry failed or unfinished ({unfinished.length})
          </Button>
        ) : null}
        {successes.length > 0 ? (
          <Button
            disabled={isRunning || isZipping}
            onClick={() => void downloadZip()}
            type="button"
            variant="secondary"
          >
            {isZipping
              ? "Creating ZIP..."
              : `Download ${successes.length} successful PDF${successes.length === 1 ? "" : "s"} as ZIP`}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p
          className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900"
          role="alert"
        >
          {error}
        </p>
      ) : null}
      {items.length > 0 ? (
        <div aria-live="polite" className="mt-5">
          <p className="text-sm font-bold text-zinc-900">
            {successes.length} of {items.length} ready
          </p>
          <ul className="mt-3 space-y-3">
            {items.map((item) => {
              const needsReview = item.result?.outputCheckReport
                ? outputNeedsReview(item.result.outputCheckReport)
                : false;
              return (
                <li
                  className="rounded-xl border border-zinc-200 p-4"
                  key={item.fileId}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 text-sm font-bold break-all text-zinc-950">
                      {item.relativePath ?? item.name}
                    </span>
                    <span className="text-xs font-semibold text-zinc-700">
                      {item.status === "success"
                        ? needsReview
                          ? "Ready — review checks"
                          : "Ready"
                        : item.status === "processing"
                          ? `Processing ${item.progress}%`
                          : item.status === "error"
                            ? "Failed"
                            : item.status === "cancelled"
                              ? "Cancelled"
                              : "Waiting"}
                    </span>
                  </div>
                  {item.message && item.status !== "success" ? (
                    <p className="mt-2 text-sm text-zinc-700">{item.message}</p>
                  ) : null}
                  {item.status === "processing" ? (
                    <progress
                      className="mt-3 h-2 w-full"
                      max={100}
                      value={item.progress}
                    />
                  ) : null}
                  {item.status === "success" && item.result?.outputBytes ? (
                    <div className="mt-3">
                      <ChristmasDownloadCelebration
                        browserOnly
                        result={item.result}
                      >
                        <Button
                          onClick={() =>
                            createDownload(
                              new Blob([item.result!.outputBytes!], {
                                type: "application/pdf",
                              }),
                              {
                                filename:
                                  item.result?.filename ??
                                  "document-recipe.pdf",
                              },
                            )
                          }
                          size="sm"
                          type="button"
                          variant="secondary"
                        >
                          Download PDF
                        </Button>
                      </ChristmasDownloadCelebration>
                      {item.result.outputCheckReport ? (
                        <details className="mt-3">
                          <summary className="cursor-pointer text-sm font-semibold text-zinc-800">
                            View output checks
                          </summary>
                          <OutputCheckReportPanel
                            report={item.result.outputCheckReport}
                          />
                        </details>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      <MobileActionBar
        disabled={!canStart}
        label="Run batch"
        onClick={() => run()}
      />
    </section>
  );
}
