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
  private pendingRecipe: Promise<void> | null = null;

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
    this.worker.onerror = (event) => {
      this.resolveRasterSupport(false);
      onError?.(event);
    };
    this.worker.onmessageerror = () => {
      this.resolveRasterSupport(false);
      onError?.(new ErrorEvent("error"));
    };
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
      const task = this.prepareRecipe(id, files, options);
      this.pendingRecipe = task;
      void task.finally(() => {
        if (this.pendingRecipe === task) this.pendingRecipe = null;
      });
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
    return this.pendingRecipe ?? Promise.resolve();
  }

  private async prepareRecipe(
    id: string,
    files: PdfWorkerFile[],
    options: PdfWorkerOptions,
  ) {
    try {
      const rasterization = await this.rasterSupport;
      if (this.terminated || this.cancelled.has(id)) return;
      if (rasterization) {
        this.send(id, files, "recipe", options);
        return;
      }

      // Use DOM canvases when worker rasterization is unavailable.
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
