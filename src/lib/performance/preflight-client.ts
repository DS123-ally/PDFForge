import { FilePipelineError } from "@/lib/files/file-errors";
import { inspectFile } from "@/lib/performance/inspect-file";
import { localJobQueue, throwIfAborted } from "@/lib/performance/job-queue";
import {
  rememberPreflight,
  type FilePreflight,
} from "@/lib/performance/preflight";
import {
  getResourceLimits,
  ResourceLimitError,
} from "@/lib/performance/resource-limits";

export async function preflightFile(
  file: File,
  kind: FilePreflight["kind"],
  options: {
    signal?: AbortSignal;
    allowProtected?: boolean;
    onWaiting?: () => void;
  } = {},
) {
  const limits = getResourceLimits();
  if (file.size * 3 + 16 * 1024 * 1024 > limits.workingBytes)
    throw new ResourceLimitError(
      "This file exceeds the conservative local memory budget for this device. Choose a smaller file or split it first.",
    );
  const lease = await localJobQueue.acquire(
    "preflight",
    options.signal,
    options.onWaiting,
  );
  try {
    throwIfAborted(options.signal);
    let facts: FilePreflight;
    if (typeof Worker === "undefined") {
      // Browsers without workers only inspect small files; large parses must
      // never fall back to blocking the UI thread.
      if (file.size > 2 * 1024 * 1024)
        throw new FilePipelineError(
          "read_failed",
          "Large file checks require Web Worker support. Use a supported browser or select a smaller file.",
        );
      facts = await inspectFile(file, kind, limits, options.allowProtected);
    } else {
      facts = await new Promise<FilePreflight>((resolve, reject) => {
        const worker = new Worker(
          new URL("../../workers/preflight.worker.ts", import.meta.url),
          { type: "module", name: "pdfforge-preflight" },
        );
        const finish = () => {
          clearTimeout(timeout);
          options.signal?.removeEventListener("abort", abort);
          worker.terminate();
        };
        const abort = () => {
          finish();
          reject(new DOMException("File checks cancelled.", "AbortError"));
        };
        const timeout = setTimeout(() => {
          finish();
          reject(
            new ResourceLimitError(
              "File checks took too long. Split the document or choose a simpler file and retry.",
            ),
          );
        }, 60_000);
        options.signal?.addEventListener("abort", abort, { once: true });
        if (options.signal?.aborted) {
          abort();
          return;
        }
        worker.onmessage = ({
          data,
        }: MessageEvent<{
          type: string;
          facts: FilePreflight;
          code?: "password_protected_pdf" | "resource_limit" | "invalid_pdf";
          message?: string;
        }>) => {
          finish();
          if (data.type === "complete") resolve(data.facts);
          else
            reject(
              new FilePipelineError(data.code ?? "read_failed", data.message),
            );
        };
        worker.onerror = () => {
          finish();
          reject(
            new FilePipelineError(
              "read_failed",
              "The local file-check worker stopped. Retry with a smaller file.",
            ),
          );
        };
        worker.onmessageerror = () => {
          finish();
          reject(new FilePipelineError("read_failed"));
        };
        try {
          worker.postMessage({
            file,
            kind,
            limits,
            allowProtected: options.allowProtected ?? false,
          });
        } catch (error) {
          finish();
          reject(error);
        }
      });
    }
    throwIfAborted(options.signal);
    rememberPreflight(file, facts);
    return facts;
  } finally {
    lease.release();
  }
}
