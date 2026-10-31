"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { ProgressIndicator } from "@/components/ui/progress-indicator";
import type { LocalOperationState } from "@/hooks/use-local-operation";
import { localJobQueue, type LocalJobKind } from "@/lib/performance/job-queue";

const jobNames: Record<LocalJobKind, string> = {
  preflight: "Checking files",
  pdf: "PDF processing",
  render: "Rendering pages",
  ocr: "Reading scanned text",
  conversion: "Converting documents",
  compare: "Comparing PDFs",
  annotation: "Exporting annotations",
  batch: "Processing a batch",
};

export function LocalQueueStatus() {
  const queue = useSyncExternalStore(
    localJobQueue.subscribe,
    localJobQueue.getSnapshot,
    localJobQueue.getServerSnapshot,
  );
  return (
    <p
      aria-live="polite"
      className={
        queue.active ? "mb-4 text-sm leading-6 text-zinc-700" : "sr-only"
      }
      data-testid="local-queue-status"
    >
      {queue.active
        ? `${jobNames[queue.active]}${queue.waiting ? ` · ${queue.waiting} waiting` : ""}`
        : "Ready to process files on your device"}
      {queue.active ? " · Processes one task at a time" : null}
    </p>
  );
}

export function LocalJobControls({
  job,
  onRetry,
}: {
  job: { state: LocalOperationState; cancel: () => void; busy: boolean };
  onRetry?: () => void;
}) {
  if (["idle", "complete"].includes(job.state.phase)) return null;
  return (
    <section
      aria-label="Local job controls"
      className="my-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4"
    >
      {job.busy ? (
        <ProgressIndicator
          label={job.state.message}
          value={job.state.progress}
        />
      ) : (
        <p className="text-sm leading-6 text-zinc-700" role="status">
          {job.state.message}
        </p>
      )}
      {job.busy ? (
        <Button
          className="mt-3"
          type="button"
          variant="secondary"
          disabled={job.state.phase === "cancelling"}
          onClick={job.cancel}
        >
          Cancel local job
        </Button>
      ) : onRetry ? (
        <Button
          className="mt-3"
          type="button"
          variant="secondary"
          onClick={onRetry}
        >
          Retry job
        </Button>
      ) : null}
    </section>
  );
}
