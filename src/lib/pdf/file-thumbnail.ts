import type {
  PDFDocumentLoadingTask,
  PDFPageProxy,
  RenderTask,
} from "pdfjs-dist";

import { getPdfJs } from "@/lib/pdf/pdfjs";
import { runFileThumbnailTask } from "@/lib/pdf/thumbnail-queue";
import { throwIfAborted } from "@/lib/performance/job-queue";
import { boundedRenderScale } from "@/lib/performance/resource-limits";

/** Render a small first page from local bytes and release the document immediately. */
export function renderPdfFileThumbnail(
  file: File,
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
) {
  return runFileThumbnailTask(async () => {
    throwIfAborted(signal);
    let loadingTask: PDFDocumentLoadingTask | null = null;
    let renderTask: RenderTask | null = null;
    let page: PDFPageProxy | null = null;
    let destroying: Promise<void> | null = null;

    function dispose() {
      renderTask?.cancel();
      renderTask = null;
      if (loadingTask && !destroying) {
        destroying = loadingTask.destroy().catch(() => undefined);
      }
      return destroying ?? Promise.resolve();
    }
    const abort = () => {
      void dispose();
    };
    signal.addEventListener("abort", abort, { once: true });

    try {
      const pdfjs = await getPdfJs();
      throwIfAborted(signal);
      const buffer = await file.arrayBuffer();
      throwIfAborted(signal);
      loadingTask = pdfjs.getDocument({
        data: new Uint8Array(buffer),
        disableAutoFetch: true,
        disableStream: true,
        useWorkerFetch: false,
        standardFontDataUrl: "/pdf-standard-fonts/",
      });
      const document = await loadingTask.promise;
      throwIfAborted(signal);
      page = await document.getPage(1);
      throwIfAborted(signal);
      const base = page.getViewport({ scale: 1 });
      const scale = boundedRenderScale(
        base.width,
        base.height,
        Math.min(128 / base.width, 168 / base.height),
      );
      const viewport = page.getViewport({ scale });
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw new Error("Canvas preview is unavailable.");
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      renderTask = page.render({
        canvas,
        canvasContext: context,
        viewport,
        background: "white",
      });
      await renderTask.promise;
      throwIfAborted(signal);
      renderTask = null;
    } finally {
      signal.removeEventListener("abort", abort);
      try {
        page?.cleanup();
      } finally {
        await dispose();
      }
    }
  });
}
