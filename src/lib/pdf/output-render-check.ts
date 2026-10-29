import { getResourceLimits } from "@/lib/performance/resource-limits";
import { pageCheckpoint, renderPdfPage } from "@/lib/performance/page-work";
import { destroyLoadingTask, getPdfJs } from "@/lib/pdf/pdfjs";
import { recognizeImage } from "@/lib/scan/ocr";

export type OutputRenderCheck = {
  ocrCheckedPages: number;
  ocrError: boolean;
  pageCount: number;
  remainingTokenCount: number;
  renderedPages: number;
  renderError: boolean;
};

export async function checkRenderedOutput(
  bytes: ArrayBuffer,
  tokens: readonly string[],
  onPage?: (checked: number, total: number) => void,
  signal?: AbortSignal,
): Promise<OutputRenderCheck> {
  const uniqueTokens = [...new Set(tokens.map((token) => token.trim()))].filter(
    Boolean,
  );
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(bytes.slice(0)),
    disableAutoFetch: true,
    disableStream: true,
    useWorkerFetch: false,
  });
  const result: OutputRenderCheck = {
    ocrCheckedPages: 0,
    ocrError: false,
    pageCount: 0,
    remainingTokenCount: 0,
    renderedPages: 0,
    renderError: false,
  };
  const remaining = new Set<string>();

  try {
    const document = await loadingTask.promise;
    result.pageCount = document.numPages;

    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      await pageCheckpoint(
        { signal },
        pageNumber,
        document.numPages,
        "Checking rendered output",
      );
      const page = await document.getPage(pageNumber);
      let canvas: HTMLCanvasElement | OffscreenCanvas | undefined;

      try {
        const viewport = page.getViewport({ scale: 1.5 });
        const width = Math.ceil(viewport.width);
        const height = Math.ceil(viewport.height);
        if (
          width < 1 ||
          height < 1 ||
          width * height > getResourceLimits().canvasPixels ||
          width > getResourceLimits().canvasEdge ||
          height > getResourceLimits().canvasEdge
        ) {
          throw new Error("The output page exceeds the render check limit.");
        }

        canvas = createCanvas(width, height);
        const context = canvas.getContext("2d", { alpha: false }) as
          CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
        if (!context) throw new Error("Canvas rendering is unavailable.");

        context.fillStyle = "white";
        context.fillRect(0, 0, width, height);
        await renderPdfPage(
          page,
          {
            canvas: canvas as HTMLCanvasElement,
            canvasContext: context as CanvasRenderingContext2D,
            viewport,
          },
          signal,
        );
        result.renderedPages += 1;

        if (uniqueTokens.length > 0 && !result.ocrError) {
          try {
            const words = await recognizeImage(
              await canvasToBlob(canvas),
              signal,
            );
            const text = normalize(words.map((word) => word.text).join(" "));
            for (const token of uniqueTokens) {
              if (text.includes(normalize(token))) remaining.add(token);
            }
            result.ocrCheckedPages += 1;
          } catch {
            result.ocrError = true;
          }
        }
      } catch {
        result.renderError = true;
        break;
      } finally {
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
        }
        page.cleanup();
      }

      onPage?.(pageNumber, document.numPages);
    }

    result.remainingTokenCount = remaining.size;
    await document.cleanup();
    return result;
  } finally {
    destroyLoadingTask(loadingTask);
  }
}

function createCanvas(width: number, height: number) {
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(width, height);
  }
  throw new Error("Canvas rendering is unavailable.");
}

function canvasToBlob(canvas: HTMLCanvasElement | OffscreenCanvas) {
  if ("convertToBlob" in canvas) return canvas.convertToBlob();
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) =>
      blob ? resolve(blob) : reject(new Error("Could not prepare output OCR.")),
    );
  });
}

function normalize(value: string) {
  return value.toLocaleLowerCase().replace(/\s+/g, " ").trim();
}
