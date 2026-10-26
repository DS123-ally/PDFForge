import type {
  PdfWorkerFile,
  PdfWorkerOperation,
  PdfWorkerOptions,
  PdfWorkerRequest,
  PdfWorkerResponse,
  PdfWorkerCapabilities,
} from "@/lib/workers/pdf-worker-types";

type WorkerHandlers = {
  onMessage: (message: PdfWorkerResponse) => void;
  onError?: (error: ErrorEvent) => void;
};

export class PdfWorkerClient {
  private worker: Worker;
  private onMessage: WorkerHandlers["onMessage"];
  private rasterSupport: Promise<boolean>;
  private resolveRasterSupport: (supported: boolean) => void = () => undefined;
  private terminated = false;
  private cancelled = new Set<string>();

  constructor({ onMessage, onError }: WorkerHandlers) {
    this.onMessage = onMessage;
    this.rasterSupport = new Promise((resolve) => {
      this.resolveRasterSupport = resolve;
    });
    this.worker = new Worker(
      new URL("../../workers/pdf.worker.ts", import.meta.url),
      {
        name: "pdfforge-pdf-worker",
        type: "module",
      },
    );
    this.setHandler(onMessage);
    if (onError) {
      this.worker.onerror = onError;
    }
  }

  setHandler(onMessage: WorkerHandlers["onMessage"]) {
    this.onMessage = onMessage;
    this.worker.onmessage = (
      event: MessageEvent<PdfWorkerResponse | PdfWorkerCapabilities>,
    ) => {
      if (event.data.type === "capabilities") {
        this.resolveRasterSupport(event.data.rasterization);
        return;
      }
      onMessage(event.data);
    };
  }

  prepare(
    id: string,
    files: PdfWorkerFile[],
    operation: PdfWorkerOperation,
    options?: PdfWorkerOptions,
  ) {
    if (
      operation === "recipe" &&
      options?.recipe?.steps.some((step) => step.type === "scan-redact-pii")
    ) {
      void this.prepareRecipe(id, files, options);
      return;
    }
    this.send(id, files, operation, options);
  }

  private send(
    id: string,
    files: PdfWorkerFile[],
    operation: PdfWorkerOperation,
    options?: PdfWorkerOptions,
  ) {
    const request: PdfWorkerRequest = {
      files,
      id,
      operation,
      options,
      type: "prepare",
    };
    const transfers = files.map((file) => file.bytes);

    this.worker.postMessage(request, transfers);
  }

  cancel(id: string) {
    this.cancelled.add(id);
    const request: PdfWorkerRequest = { id, type: "cancel" };
    this.worker.postMessage(request);
  }

  terminate() {
    this.terminated = true;
    this.resolveRasterSupport(false);
    this.worker.terminate();
  }

  private async prepareRecipe(
    id: string,
    files: PdfWorkerFile[],
    options: PdfWorkerOptions,
  ) {
    const rasterization = await this.rasterSupport;
    if (this.terminated || this.cancelled.has(id)) return;
    if (rasterization) {
      this.send(id, files, "recipe", options);
      return;
    }

    // Use the identical local pipeline with DOM canvases when the worker
    // cannot rasterize. No document bytes are sent to any service.
    try {
      const { runRecipe } = await import("@/lib/recipes/run-recipe");
      const result = await runRecipe(files, options.recipe!.steps, {
        isCancelled: () => this.terminated || this.cancelled.has(id),
        onProgress: (progress, message) => {
          if (!this.terminated && !this.cancelled.has(id))
            this.onMessage({ id, type: "progress", progress, message });
        },
      });
      if (!this.terminated && !this.cancelled.has(id)) {
        this.onMessage({
          id,
          type: "complete",
          result: {
            ...result,
            totalBytes: files.reduce((total, file) => total + file.size, 0),
          },
        });
      }
    } catch {
      if (!this.terminated && !this.cancelled.has(id))
        this.onMessage({
          id,
          type: "error",
          code: "processing_failed",
          message: "The local recipe could not prepare these files.",
        });
    } finally {
      this.cancelled.delete(id);
    }
  }
}
