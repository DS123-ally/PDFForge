"use client";
import { localJobQueue, throwIfAborted } from "@/lib/performance/job-queue";
import { assertWorkload } from "@/lib/performance/preflight";
import { assertOutputBudget } from "@/lib/performance/resource-limits";

import { useCallback, useEffect, useRef, useState } from "react";

import type { LocalUploadedFile } from "@/components/pdf/file-uploader";
import {
  type BatchRecipeItem,
  validateBatchRecipe,
} from "@/lib/recipes/batch-recipe";
import type { RecipeStep } from "@/lib/recipes/recipe";
import { PdfWorkerClient } from "@/lib/workers/pdf-worker-client";
import type { PdfWorkerResult } from "@/lib/workers/pdf-worker-types";
import { registerTemporaryCleanup } from "@/lib/privacy/temporary-data";

export function useBatchRecipeProcessor() {
  const [items, setItems] = useState<BatchRecipeItem[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const itemsRef = useRef<BatchRecipeItem[]>([]);
  const runIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const workerRef = useRef<PdfWorkerClient | null>(null);
  const runningRef = useRef(false);

  const replaceItems = useCallback((next: BatchRecipeItem[]) => {
    itemsRef.current = next;
    setItems(next);
  }, []);

  const updateItem = useCallback(
    (fileId: string, patch: Partial<BatchRecipeItem>) => {
      replaceItems(
        itemsRef.current.map((item) =>
          item.fileId === fileId ? { ...item, ...patch } : item,
        ),
      );
    },
    [replaceItems],
  );

  const stop = useCallback(() => {
    runIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    workerRef.current?.terminate();
    workerRef.current = null;
    runningRef.current = false;
  }, []);

  const cancel = useCallback(() => {
    if (!runningRef.current) return;
    stop();
    replaceItems(
      itemsRef.current.map((item) =>
        item.status === "queued" || item.status === "processing"
          ? { ...item, status: "cancelled", message: "Not processed" }
          : item,
      ),
    );
    setIsRunning(false);
  }, [replaceItems, stop]);

  useEffect(() => {
    const unregister = registerTemporaryCleanup(cancel);
    return () => {
      unregister();
      stop();
    };
  }, [cancel, stop]);

  const reset = useCallback(() => {
    stop();
    replaceItems([]);
    setIsRunning(false);
  }, [replaceItems, stop]);

  const start = useCallback(
    async (
      files: readonly LocalUploadedFile[],
      steps: readonly RecipeStep[],
      retryUnfinished = false,
    ) => {
      if (runningRef.current || files.length === 0) return;
      validateBatchRecipe(steps);

      const selected = retryUnfinished
        ? itemsRef.current.map((item) =>
            item.status === "success"
              ? item
              : {
                  ...item,
                  status: "queued" as const,
                  progress: 0,
                  message: undefined,
                },
          )
        : files.map((file) => ({
            fileId: file.id,
            name: file.file.name,
            relativePath: file.relativePath,
            status: "queued" as const,
            progress: 0,
          }));
      const pending = selected.filter((item) => item.status === "queued");
      if (pending.length === 0) return;

      replaceItems(selected);
      runningRef.current = true;
      setIsRunning(true);
      const runId = ++runIdRef.current;
      const controller = new AbortController();
      abortRef.current = controller;
      const frozenSteps = structuredClone(steps) as RecipeStep[];

      try {
        for (const item of pending) {
          if (controller.signal.aborted || runId !== runIdRef.current) break;
          const selectedFile = files.find((file) => file.id === item.fileId);
          if (!selectedFile) continue;

          updateItem(item.fileId, {
            status: "processing",
            progress: 0,
            message: "Reading PDF",
          });
          let lease:
            Awaited<ReturnType<typeof localJobQueue.acquire>> | undefined;
          try {
            lease = await localJobQueue.acquire(
              "batch",
              controller.signal,
              (position) =>
                updateItem(item.fileId, {
                  message: `Waiting for local job · queue position ${position}`,
                }),
            );
            throwIfAborted(controller.signal);
            assertWorkload(
              [selectedFile.file],
              frozenSteps.some((step) => step.type === "scan-redact-pii")
                ? "ocr"
                : "pdf",
            );
            const bytes = await selectedFile.file.arrayBuffer();
            if (controller.signal.aborted) break;
            const result = await runOneRecipe(
              selectedFile,
              bytes,
              frozenSteps,
              controller.signal,
              (progress, message) =>
                updateItem(item.fileId, { progress, message }),
              (worker) => {
                workerRef.current = worker;
              },
            );
            if (controller.signal.aborted || runId !== runIdRef.current) break;
            if (result.outputBytes)
              assertOutputBudget(result.outputBytes.byteLength);
            assertOutputBudget(
              itemsRef.current.reduce(
                (sum, item) =>
                  sum + (item.result?.outputBytes?.byteLength ?? 0),
                result.outputBytes?.byteLength ?? 0,
              ),
            );
            updateItem(item.fileId, {
              status: "success",
              progress: 100,
              message: "Ready",
              result,
            });
          } catch (error) {
            if (controller.signal.aborted || runId !== runIdRef.current) break;
            updateItem(item.fileId, {
              status: "error",
              message:
                error instanceof Error
                  ? error.message
                  : "This PDF could not be processed.",
            });
          } finally {
            lease?.release();
            if (runId === runIdRef.current) workerRef.current = null;
          }
        }
      } finally {
        if (runId === runIdRef.current) {
          abortRef.current = null;
          runningRef.current = false;
          setIsRunning(false);
        }
      }
    },
    [replaceItems, updateItem],
  );

  return { cancel, isRunning, items, reset, start };
}

function runOneRecipe(
  file: LocalUploadedFile,
  bytes: ArrayBuffer,
  steps: RecipeStep[],
  signal: AbortSignal,
  onProgress: (progress: number, message: string) => void,
  onWorker: (worker: PdfWorkerClient) => void,
) {
  return new Promise<PdfWorkerResult>((resolve, reject) => {
    const jobId = crypto.randomUUID();
    let settled = false;
    let worker: PdfWorkerClient | null = null;
    const finish = (result?: PdfWorkerResult, error?: Error) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener("abort", onAbort);
      void Promise.resolve(worker?.terminate()).finally(() => {
        if (error) reject(error);
        else if (result?.outputBytes) resolve(result);
        else reject(new Error("The recipe produced no PDF."));
      });
    };
    const onAbort = () => finish(undefined, new Error("Processing cancelled"));
    signal.addEventListener("abort", onAbort, { once: true });

    try {
      if (signal.aborted) {
        onAbort();
        return;
      }
      worker = new PdfWorkerClient({
        onMessage: (message) => {
          if (message.id !== jobId) return;
          if (message.type === "progress")
            onProgress(message.progress, message.message);
          else if (message.type === "complete") finish(message.result);
          else if (message.type === "error")
            finish(undefined, new Error(message.message));
          else if (message.type === "cancelled")
            finish(undefined, new Error(message.reason));
        },
        onError: () =>
          finish(
            undefined,
            new Error("The local PDF worker stopped unexpectedly."),
          ),
      });
      onWorker(worker);
      worker.prepare(
        jobId,
        [
          {
            bytes,
            id: file.id,
            name: file.file.name,
            size: file.file.size,
          },
        ],
        "recipe",
        { recipe: { steps } },
      );
    } catch (error) {
      finish(
        undefined,
        error instanceof Error
          ? error
          : new Error("The local PDF worker could not start."),
      );
    }
  });
}
