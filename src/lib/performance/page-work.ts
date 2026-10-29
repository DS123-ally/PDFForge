import type { PDFPageProxy } from "pdfjs-dist";
import { yieldToBrowser } from "@/lib/performance/job-queue";
import { resourceCheckpoint } from "@/lib/performance/resource-limits";

export type PageWorkOptions = {
  signal?: AbortSignal;
  onProgress?: (completed: number, total: number, message: string) => void;
};

export async function pageCheckpoint(
  options: PageWorkOptions,
  completed: number,
  total: number,
  message = `Processing page ${completed} of ${total}`,
) {
  resourceCheckpoint(options.signal);
  options.onProgress?.(completed, total, message);
  await yieldToBrowser(options.signal);
}

export async function renderPdfPage(
  page: PDFPageProxy,
  parameters: Parameters<PDFPageProxy["render"]>[0],
  signal?: AbortSignal,
) {
  resourceCheckpoint(signal);
  const task = page.render(parameters);
  const cancel = () => task.cancel();
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    await task.promise;
    resourceCheckpoint(signal);
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
}
