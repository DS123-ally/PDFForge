"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import type { LocalUploadedFile } from "@/components/pdf/file-uploader";
import { PdfWorkerClient } from "@/lib/workers/pdf-worker-client";
import {
  initialProcessingState,
  processingReducer,
} from "@/lib/workers/processing-state";
import type {
  PdfWorkerFile,
  PdfWorkerOperation,
  PdfWorkerOptions,
  PdfWorkerResponse,
} from "@/lib/workers/pdf-worker-types";
import { shouldReusePdfWorker } from "@/lib/workers/worker-lifecycle";
import { registerTemporaryCleanup } from "@/lib/privacy/temporary-data";
import {
  localJobQueue,
  isJobCancelled,
  throwIfAborted,
} from "@/lib/performance/job-queue";
import { assertWorkload } from "@/lib/performance/preflight";
import {
  assertOutputBudget,
  resourceCheckpoint,
  ResourceLimitError,
} from "@/lib/performance/resource-limits";

type StartArgs = [
  readonly LocalUploadedFile[],
  PdfWorkerOperation,
  PdfWorkerOptions | undefined,
];
let nextJobId = 0;
export function usePdfWorkerProcessor() {
  const [state, dispatch] = useReducer(
    processingReducer,
    initialProcessingState,
  );
  const clientRef = useRef<PdfWorkerClient | null>(null);
  const jobIdRef = useRef<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const releaseRef = useRef<(() => void) | null>(null);
  const lastRef = useRef<StartArgs | null>(null);
  const cleanupWorker = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    const stopped = clientRef.current?.terminate();
    clientRef.current = null;
    jobIdRef.current = null;
    const release = releaseRef.current;
    releaseRef.current = null;
    void Promise.resolve(stopped).finally(() => release?.());
  }, []);
  useEffect(() => {
    const unregister = registerTemporaryCleanup(() => {
      lastRef.current = null;
      cleanupWorker();
    });
    return () => {
      unregister();
      cleanupWorker();
      lastRef.current = null;
    };
  }, [cleanupWorker]);
  const reset = useCallback(() => {
    cleanupWorker();
    lastRef.current = null;
    dispatch({ type: "reset" });
  }, [cleanupWorker]);
  const cancel = useCallback(() => {
    if (!jobIdRef.current) return;
    cleanupWorker();
    dispatch({ type: "cancelled" });
  }, [cleanupWorker]);
  const start = useCallback(
    async (
      selectedFiles: readonly LocalUploadedFile[],
      operation: PdfWorkerOperation = "prepare",
      options?: PdfWorkerOptions,
    ) => {
      if (!selectedFiles.length || jobIdRef.current) return;
      const jobId =
        globalThis.crypto?.randomUUID?.() ?? `local-job-${++nextJobId}`;
      const controller = new AbortController();
      controllerRef.current = controller;
      jobIdRef.current = jobId;
      lastRef.current = [selectedFiles, operation, options];
      dispatch({ type: "start" });
      let lease: Awaited<ReturnType<typeof localJobQueue.acquire>> | undefined;
      try {
        const kind = options?.recipe?.steps.some(
          (step) => step.type === "scan-redact-pii",
        )
          ? "ocr"
          : operation === "images-to-pdf"
            ? "render"
            : "pdf";
        lease = await localJobQueue.acquire(
          kind,
          controller.signal,
          (position) => {
            if (jobIdRef.current === jobId)
              dispatch({
                type: "progress",
                progress: 0,
                message: `Waiting for another local job · queue position ${position}`,
              });
          },
        );
        throwIfAborted(controller.signal);
        assertWorkload(
          selectedFiles.map((entry) => entry.file),
          kind,
        );
        resourceCheckpoint(controller.signal);
        const files: PdfWorkerFile[] = [];
        // A cancelled file read must not start a late worker.
        for (const selected of selectedFiles) {
          throwIfAborted(controller.signal);
          const bytes = await selected.file.arrayBuffer();
          throwIfAborted(controller.signal);
          files.push({
            bytes,
            id: selected.id,
            name: selected.file.name,
            size: selected.file.size,
          });
        }
        if (jobIdRef.current !== jobId) return;
        const onMessage = (message: PdfWorkerResponse) => {
          if (message.id !== jobIdRef.current) return;
          if (message.type === "progress") {
            dispatch({
              type: "progress",
              progress: message.progress,
              message: message.message,
            });
            return;
          }
          if (message.type === "complete") {
            try {
              if (message.result.outputBytes)
                assertOutputBudget(message.result.outputBytes.byteLength);
            } catch (error) {
              dispatch({
                type: "error",
                code: "resource_limit",
                message: (error as Error).message,
              });
              cleanupWorker();
              return;
            }
            jobIdRef.current = null;
            controllerRef.current = null;
            releaseRef.current?.();
            releaseRef.current = null;
            dispatch({ type: "complete", result: message.result });
            if (!shouldReusePdfWorker(operation, options)) {
              clientRef.current?.terminate();
              clientRef.current = null;
            }
            return;
          }
          if (message.type === "cancelled")
            dispatch({ type: "cancelled", message: message.reason });
          else
            dispatch({
              type: "error",
              code: message.code,
              message: message.message,
            });
          cleanupWorker();
        };
        if (clientRef.current) clientRef.current.setHandler(onMessage);
        else {
          const client = new PdfWorkerClient({
            onMessage,
            onError: () => {
              if (clientRef.current !== client || !jobIdRef.current) return;
              dispatch({
                type: "error",
                code: "worker_unavailable",
                message:
                  "The local worker stopped. Retry with a smaller file or fewer pages.",
              });
              cleanupWorker();
            },
          });
          clientRef.current = client;
        }
        releaseRef.current = lease.release;
        lease = undefined;
        clientRef.current.prepare(jobId, files, operation, options);
      } catch (error) {
        if (jobIdRef.current !== jobId) return;
        if (isJobCancelled(error) || controller.signal.aborted)
          dispatch({ type: "cancelled" });
        else
          dispatch({
            type: "error",
            code:
              error instanceof ResourceLimitError
                ? "resource_limit"
                : "worker_unavailable",
            message:
              error instanceof ResourceLimitError
                ? error.message
                : "The local worker could not start. Retry with a smaller file.",
          });
        cleanupWorker();
      } finally {
        lease?.release();
      }
    },
    [cleanupWorker],
  );
  const retry = useCallback(() => {
    if (lastRef.current) void start(...lastRef.current);
  }, [start]);
  return { cancel, reset, retry, start, state };
}
