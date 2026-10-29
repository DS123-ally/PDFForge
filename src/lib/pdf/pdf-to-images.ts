import {
  boundedRenderScale,
  assertOutputBudget,
} from "@/lib/performance/resource-limits";
import {
  pageCheckpoint,
  renderPdfPage,
  type PageWorkOptions,
} from "@/lib/performance/page-work";
import JSZip from "jszip";

import { createOutputName } from "@/lib/files/create-output-name";
import { getPdfJs } from "@/lib/pdf/pdfjs";

export type PdfImageFormat = "png" | "jpg";

export type PdfToImagesOptions = PageWorkOptions & {
  format: PdfImageFormat;
  pages: readonly number[];
  quality: number;
  scale: number;
  sourceName: string;
};

export type PdfImageOutput = {
  bytes: Blob;
  filename: string;
  pageNumber: number;
  renderedScale?: number;
};

export async function pdfToImages(file: File, options: PdfToImagesOptions) {
  const pdfjs = await getPdfJs();
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    disableAutoFetch: true,
    disableStream: true,
    useWorkerFetch: false,
  });

  try {
    const document = await loadingTask.promise;
    const outputs: PdfImageOutput[] = [];
    let totalBytes = 0;

    for (const pageNumber of options.pages) {
      await pageCheckpoint(
        options,
        outputs.length,
        options.pages.length,
        `Rendering page ${outputs.length + 1} of ${options.pages.length}`,
      );
      if (pageNumber < 1 || pageNumber > document.numPages) {
        throw new Error(`Choose pages between 1 and ${document.numPages}.`);
      }

      const page = await document.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      const scale = boundedRenderScale(base.width, base.height, options.scale);
      const viewport = page.getViewport({ scale });
      const canvas = globalThis.document.createElement("canvas");
      const context = canvas.getContext("2d", {
        alpha: options.format === "png",
      });

      if (!context) {
        throw new Error("This browser cannot render PDF pages to images.");
      }

      try {
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        context.fillStyle = "white";
        context.fillRect(0, 0, canvas.width, canvas.height);

        await renderPdfPage(
          page,
          {
            canvas,
            canvasContext: context,
            viewport,
          },
          options.signal,
        );

        const bytes = await canvasToBlob(
          canvas,
          options.format,
          options.quality,
        );
        totalBytes += bytes.size;
        assertOutputBudget(totalBytes);
        outputs.push({
          bytes,
          renderedScale: scale,
          filename: createOutputName(options.sourceName, {
            extension: `.${options.format}`,
            suffix: `page-${pageNumber}`,
          }),
          pageNumber,
        });
        canvas.width = 0;
        canvas.height = 0;
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }
    }
    await pageCheckpoint(
      options,
      outputs.length,
      options.pages.length,
      "Page images ready",
    );

    await document.cleanup();
    return outputs;
  } finally {
    await loadingTask.destroy();
  }
}

export async function createImagesZip(
  outputs: readonly PdfImageOutput[],
  sourceName: string,
  options: PageWorkOptions = {},
) {
  const zip = new JSZip();

  assertOutputBudget(
    outputs.reduce((sum, output) => sum + output.bytes.size, 0),
  );
  let completed = 0;
  for (const output of outputs) {
    await pageCheckpoint(
      options,
      completed++,
      outputs.length,
      "Preparing images ZIP",
    );
    zip.file(output.filename, await output.bytes.arrayBuffer());
  }

  const bytes = await zip.generateAsync(
    { type: "uint8array" },
    ({ percent }) => {
      if (options.signal?.aborted)
        throw new DOMException("Cancelled", "AbortError");
      options.onProgress?.(percent, 100, "Creating images ZIP");
    },
  );
  assertOutputBudget(bytes.byteLength);
  await pageCheckpoint(
    options,
    outputs.length,
    outputs.length,
    "Images ZIP ready",
  );
  return {
    bytes: new Blob([toArrayBuffer(bytes)], {
      type: "application/zip",
    }),
    filename: createOutputName(sourceName, {
      extension: ".zip",
      suffix: "images",
    }),
  };
}

function toArrayBuffer(bytes: Uint8Array) {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: PdfImageFormat,
  quality: number,
) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }

        reject(new Error("This browser could not export the rendered page."));
      },
      format === "png" ? "image/png" : "image/jpeg",
      quality,
    );
  });
}
