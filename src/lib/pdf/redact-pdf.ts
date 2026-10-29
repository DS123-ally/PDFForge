import {
  boundedRenderScale,
  assertOutputBudget,
} from "@/lib/performance/resource-limits";
import { savePdf } from "@/lib/pdf/save-pdf";
import {
  pageCheckpoint,
  renderPdfPage,
  type PageWorkOptions,
} from "@/lib/performance/page-work";
import type { PDFPageProxy } from "pdfjs-dist";
import { PDFDocument } from "pdf-lib";

import { createOutputName } from "@/lib/files/create-output-name";
import { getPdfJs } from "@/lib/pdf/pdfjs";
import { toArrayBuffer } from "@/lib/pdf/password-pdf";

export type RedactionRegion = {
  height: number;
  pageNumber: number;
  width: number;
  x: number;
  y: number;
};

export type RedactPdfOptions = PageWorkOptions & {
  rasterizePages?: readonly number[];
  regions: readonly RedactionRegion[];
  scale?: number;
  sourceName?: string;
};

export function percentRectToPdfRegion(
  pageSize: { height: number; width: number },
  pageNumber: number,
  rect: { height: number; left: number; top: number; width: number },
): RedactionRegion {
  const width = (clampPercent(rect.width) / 100) * pageSize.width;
  const height = (clampPercent(rect.height) / 100) * pageSize.height;
  const x = (clampPercent(rect.left) / 100) * pageSize.width;
  const y =
    pageSize.height - (clampPercent(rect.top) / 100) * pageSize.height - height;

  return {
    height,
    pageNumber,
    width,
    x,
    y,
  };
}

export async function redactPdf(file: File, options: RedactPdfOptions) {
  return redactPdfBuffer(await file.arrayBuffer(), {
    ...options,
    sourceName: options.sourceName ?? file.name,
  });
}

export async function redactPdfBuffer(
  sourceBytes: ArrayBuffer,
  options: RedactPdfOptions,
) {
  const regions = options.regions.filter(
    (region) => region.width > 0 && region.height > 0,
  );
  const rasterizePages = new Set(options.rasterizePages ?? []);

  if (regions.length === 0 && rasterizePages.size === 0) {
    throw new Error("Draw or add at least one redaction region.");
  }

  const source = await PDFDocument.load(sourceBytes);
  const output = await PDFDocument.create();
  const scale = options.scale ?? 2;
  let encodedBytes = 0;

  for (let index = 0; index < source.getPageCount(); index += 1) {
    const pageNumber = index + 1;
    await pageCheckpoint(
      options,
      pageNumber,
      source.getPageCount(),
      "Redacting pages locally",
    );
    const pageRegions = regions.filter(
      (region) => region.pageNumber === pageNumber,
    );

    if (pageRegions.length === 0 && !rasterizePages.has(pageNumber)) {
      const [copiedPage] = await output.copyPages(source, [index]);
      output.addPage(copiedPage);
      continue;
    }

    const pngBytes = await renderRedactedPage(
      sourceBytes,
      pageNumber,
      pageRegions,
      scale,
      options.signal,
    );
    encodedBytes += pngBytes.byteLength;
    assertOutputBudget(encodedBytes);
    const image = await output.embedPng(pngBytes);
    const size = source.getPage(index).getSize();
    const page = output.addPage([size.width, size.height]);
    page.drawImage(image, {
      height: size.height,
      width: size.width,
      x: 0,
      y: 0,
    });
  }

  return {
    fileCount: 1,
    filename: createOutputName(options.sourceName ?? "document.pdf", {
      suffix: "redacted",
    }),
    outputBytes: toArrayBuffer(await savePdf(output)),
    totalPages: output.getPageCount(),
  };
}

export async function rasterizeUnlockedPdf(
  file: File,
  password: string,
  sourceName = file.name,
  options: PageWorkOptions = {},
) {
  const pdfjs = await getPdfJs();
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    disableAutoFetch: true,
    disableStream: true,
    password,
    useWorkerFetch: false,
  });

  try {
    const document = await loadingTask.promise;
    const output = await PDFDocument.create();

    let encodedBytes = 0;
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      await pageCheckpoint(
        options,
        pageNumber,
        document.numPages,
        "Rebuilding unlocked pages",
      );
      const page = await document.getPage(pageNumber);
      const pngBytes = await renderPdfPageToPng(
        page,
        2,
        undefined,
        options.signal,
      );
      encodedBytes += pngBytes.byteLength;
      assertOutputBudget(encodedBytes);
      const image = await output.embedPng(pngBytes);
      const viewport = page.getViewport({ scale: 1 });
      const outputPage = output.addPage([viewport.width, viewport.height]);
      outputPage.drawImage(image, {
        height: viewport.height,
        width: viewport.width,
        x: 0,
        y: 0,
      });
      page.cleanup();
    }

    await document.cleanup();

    return {
      fileCount: 1,
      filename: createOutputName(sourceName, { suffix: "unlocked-raster" }),
      outputBytes: toArrayBuffer(await savePdf(output)),
      totalPages: document.numPages,
      wasEncrypted: true,
    };
  } finally {
    await loadingTask.destroy();
  }
}

async function renderRedactedPage(
  sourceBytes: ArrayBuffer,
  pageNumber: number,
  regions: readonly RedactionRegion[],
  scale: number,
  signal?: AbortSignal,
) {
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(sourceBytes.slice(0)),
    disableAutoFetch: true,
    disableStream: true,
    useWorkerFetch: false,
  });

  try {
    const document = await loadingTask.promise;
    const page = await document.getPage(pageNumber);
    const pngBytes = await renderPdfPageToPng(
      page,
      scale,
      (context, viewport, actualScale) => {
        context.fillStyle = "#000000";

        for (const region of regions) {
          const x = region.x * actualScale;
          const width = region.width * actualScale;
          const height = region.height * actualScale;
          const y = viewport.height - region.y * actualScale - height;
          context.fillRect(x, y, width, height);
        }
      },
      signal,
    );
    page.cleanup();
    await document.cleanup();
    return pngBytes;
  } finally {
    await loadingTask.destroy();
  }
}

async function renderPdfPageToPng(
  page: PDFPageProxy,
  scale: number,
  afterRender?: (
    context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
    viewport: { height: number; width: number },
    actualScale: number,
  ) => void,
  signal?: AbortSignal,
) {
  const base = page.getViewport({ scale: 1 });
  const actualScale = boundedRenderScale(base.width, base.height, scale);
  const viewport = page.getViewport({ scale: actualScale });
  const canvas = createRasterCanvas(
    Math.floor(viewport.width),
    Math.floor(viewport.height),
  );
  try {
    const context = canvas.getContext("2d", { alpha: false }) as
      CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;

    if (!context) {
      throw new Error("This browser cannot rasterize PDF pages.");
    }

    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    await renderPdfPage(
      page,
      {
        canvas: canvas as HTMLCanvasElement,
        canvasContext: context as CanvasRenderingContext2D,
        viewport,
      },
      signal,
    );
    afterRender?.(context, viewport, actualScale);

    const bytes = await canvasToPngBytes(canvas);
    canvas.width = 0;
    canvas.height = 0;
    return bytes;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    page.cleanup();
  }
}

function createRasterCanvas(width: number, height: number) {
  if (typeof globalThis.document !== "undefined") {
    const canvas = globalThis.document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(width, height);
  }

  throw new Error("This browser cannot rasterize PDF pages.");
}

function canvasToPngBytes(canvas: HTMLCanvasElement | OffscreenCanvas) {
  if ("convertToBlob" in canvas) {
    return canvas
      .convertToBlob({ type: "image/png" })
      .then(async (blob) => new Uint8Array(await blob.arrayBuffer()));
  }

  return new Promise<Uint8Array>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("This browser could not export the redacted page."));
        return;
      }

      void blob.arrayBuffer().then((buffer) => resolve(new Uint8Array(buffer)));
    }, "image/png");
  });
}

function clampPercent(value: number) {
  return Math.min(100, Math.max(0, value));
}
