import {
  boundedRenderScale,
  assertOutputBudget,
} from "@/lib/performance/resource-limits";
import { pageCheckpoint, renderPdfPage } from "@/lib/performance/page-work";
import { PDFDocument } from "pdf-lib";

import { getPdfJs } from "@/lib/pdf/pdfjs";
import {
  PdfCorruptError,
  PdfPasswordProtectedError,
} from "@/lib/pdf/pdf-errors";
import { loadPdf } from "@/lib/pdf/load-pdf";
import { savePdf } from "@/lib/pdf/save-pdf";

export type CompressMode = "rewrite" | "pictures";

export type PicturePresetId = "smaller" | "balanced" | "clearer";

export const compressFidelity: Record<
  CompressMode,
  { detail: string; label: string }
> = {
  pictures: {
    label: "Page pictures",
    detail:
      "Each page is drawn as a JPEG in a new PDF. This can shrink scans and photo pages. Selectable text, links, forms, attachments, and signatures are not kept.",
  },
  rewrite: {
    label: "Lossless rewrite",
    detail:
      "The file is resaved with compressed object streams. Selectable text stays selectable. A smaller file is a new PDF, so signatures, tags, and uncommon annotations can be dropped. When the rewrite is not smaller, the download is your original file.",
  },
};

export const picturePresets: Record<
  PicturePresetId,
  { label: string; quality: number; scale: number }
> = {
  balanced: { label: "Balanced", quality: 0.72, scale: 1.5 },
  clearer: { label: "Clearer", quality: 0.85, scale: 2 },
  smaller: { label: "Smaller", quality: 0.55, scale: 1 },
};

const minimumPictureQuality = 0.38;
const minimumPictureScale = 0.75;
const mebibyte = 1024 * 1024;

export class CompressPdfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CompressPdfError";
  }
}

export type CompressResult = {
  bytes: Uint8Array;
  keptOriginal: boolean;
  originalBytes: number;
  outputBytes: number;
  pageCount: number;
  pictureSettings?: { quality: number; scale: number };
  warnings: string[];
};

export function parseTargetMegabytes(value: string) {
  if (!value.trim()) return undefined;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0.01 || amount > 2048) {
    throw new CompressPdfError("Enter a target from 0.01 to 2048 MB.");
  }
  return Math.round(amount * mebibyte);
}

export async function rewritePdf(bytes: Uint8Array): Promise<CompressResult> {
  const document = await loadSource(bytes);
  const output = await savePdf(document);
  const keptOriginal = output.byteLength >= bytes.byteLength;

  return {
    bytes: keptOriginal ? bytes : output,
    keptOriginal,
    originalBytes: bytes.byteLength,
    outputBytes: keptOriginal ? bytes.byteLength : output.byteLength,
    pageCount: document.getPageCount(),
    warnings: [],
  };
}

export async function picturePdf(
  bytes: Uint8Array,
  preset: PicturePresetId,
  options: PictureOptions = {},
): Promise<CompressResult> {
  const settings = picturePresets[preset];
  const rendered = await renderPicturePdf(bytes, settings, options);
  const output = rendered.bytes;
  const keptOriginal = output.byteLength >= bytes.byteLength;

  return {
    bytes: keptOriginal ? bytes : output,
    keptOriginal,
    originalBytes: bytes.byteLength,
    outputBytes: keptOriginal ? bytes.byteLength : output.byteLength,
    pageCount: rendered.pageCount,
    pictureSettings: keptOriginal ? undefined : settings,
    warnings: rendered.warnings,
  };
}

export async function picturePdfToTarget(
  bytes: Uint8Array,
  preset: PicturePresetId,
  targetBytes: number,
  options: PictureOptions = {},
): Promise<CompressResult> {
  if (!Number.isFinite(targetBytes) || targetBytes < 1) {
    throw new CompressPdfError("Enter a valid target size.");
  }

  if (bytes.byteLength <= targetBytes) {
    return {
      bytes,
      keptOriginal: true,
      originalBytes: bytes.byteLength,
      outputBytes: bytes.byteLength,
      pageCount: await countPages(bytes),
      warnings: [],
    };
  }

  const candidates = targetPictureSettings(preset);
  let best: {
    bytes: Uint8Array;
    pageCount: number;
    settings: PictureSettings;
    warnings: string[];
  } | null = null;

  for (const [index, settings] of candidates.entries()) {
    if (options.signal?.aborted)
      throw new CompressPdfError("Compression cancelled.");
    const rendered = await renderPicturePdf(bytes, settings, {
      ...options,
      onProgress: (_attempt, _attempts, page, total) =>
        options.onProgress?.(index + 1, candidates.length, page, total),
    });

    if (
      rendered.bytes.byteLength < bytes.byteLength &&
      (!best || rendered.bytes.byteLength < best.bytes.byteLength)
    ) {
      best = { ...rendered, settings };
    }

    if (rendered.bytes.byteLength <= targetBytes) {
      return {
        bytes: rendered.bytes,
        keptOriginal: false,
        originalBytes: bytes.byteLength,
        outputBytes: rendered.bytes.byteLength,
        pageCount: rendered.pageCount,
        pictureSettings: settings,
        warnings: rendered.warnings,
      };
    }
  }

  if (!best) {
    return {
      bytes,
      keptOriginal: true,
      originalBytes: bytes.byteLength,
      outputBytes: bytes.byteLength,
      pageCount: await countPages(bytes),
      warnings: [
        "The target could not be reached without making the file larger.",
      ],
    };
  }

  return {
    bytes: best.bytes,
    keptOriginal: false,
    originalBytes: bytes.byteLength,
    outputBytes: best.bytes.byteLength,
    pageCount: best.pageCount,
    pictureSettings: best.settings,
    warnings: [
      ...best.warnings,
      "The target could not be reached within the available picture quality range.",
    ],
  };
}

export async function picturePagesToPdf(
  pages: readonly { height: number; jpeg: Uint8Array; width: number }[],
) {
  if (pages.length === 0) {
    throw new CompressPdfError("This PDF has no pages.");
  }

  const pdf = await PDFDocument.create();

  for (const page of pages) {
    const image = await pdf.embedJpg(page.jpeg);
    const pdfPage = pdf.addPage([page.width, page.height]);
    pdfPage.drawImage(image, {
      height: page.height,
      width: page.width,
      x: 0,
      y: 0,
    });
  }

  return savePdf(pdf);
}

type PictureSettings = { quality: number; scale: number };
type PictureOptions = {
  onProgress?: (
    attempt: number,
    attempts: number,
    page: number,
    pages: number,
  ) => void;
  signal?: AbortSignal;
};

function targetPictureSettings(preset: PicturePresetId): PictureSettings[] {
  const preferred = picturePresets[preset];
  const candidates = [
    preferred,
    {
      quality: Math.min(preferred.quality, 0.7),
      scale: Math.min(preferred.scale, 1.5),
    },
    {
      quality: Math.min(preferred.quality, 0.55),
      scale: Math.min(preferred.scale, 1.2),
    },
    {
      quality: Math.min(preferred.quality, 0.45),
      scale: Math.min(preferred.scale, 1),
    },
    { quality: minimumPictureQuality, scale: minimumPictureScale },
  ];
  return candidates.filter(
    (candidate, index) =>
      candidates.findIndex(
        (other) =>
          other.quality === candidate.quality &&
          other.scale === candidate.scale,
      ) === index,
  );
}

async function countPages(bytes: Uint8Array) {
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: bytes.slice(),
    disableAutoFetch: true,
    disableStream: true,
    useWorkerFetch: false,
  });
  try {
    return (await loadingTask.promise).numPages;
  } finally {
    await loadingTask.destroy();
  }
}

async function renderPicturePdf(
  bytes: Uint8Array,
  settings: PictureSettings,
  options: PictureOptions,
) {
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: bytes.slice(),
    disableAutoFetch: true,
    disableStream: true,
    useWorkerFetch: false,
  });

  try {
    const document = await loadingTask.promise;

    const output = await PDFDocument.create();
    let clamped = false;
    let encodedBytes = 0;

    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      if (options.signal?.aborted)
        throw new CompressPdfError("Compression cancelled.");
      await pageCheckpoint(
        { signal: options.signal },
        pageNumber - 1,
        document.numPages,
      );
      const page = await document.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      const scale = boundedRenderScale(base.width, base.height, settings.scale);
      clamped ||= scale < settings.scale;

      const viewport = page.getViewport({ scale });
      const canvas = globalThis.document.createElement("canvas");
      const context = canvas.getContext("2d", { alpha: false });

      if (!context) {
        throw new CompressPdfError("This browser cannot redraw PDF pages.");
      }

      try {
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        await renderPdfPage(
          page,
          { canvas, canvasContext: context, viewport },
          options.signal,
        );
        page.cleanup();
        const jpeg = await canvasToJpeg(canvas, settings.quality);
        encodedBytes += jpeg.byteLength;
        assertOutputBudget(encodedBytes);
        const image = await output.embedJpg(jpeg);
        output.addPage([base.width, base.height]).drawImage(image, {
          height: base.height,
          width: base.width,
          x: 0,
          y: 0,
        });
        canvas.width = 0;
        canvas.height = 0;
        options.onProgress?.(1, 1, pageNumber, document.numPages);
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }
    }

    await document.cleanup();

    return {
      bytes: await savePdf(output),
      pageCount: document.numPages,
      warnings: clamped
        ? ["A page was drawn smaller so it would fit in this browser."]
        : [],
    };
  } catch (error) {
    throw toCompressError(error);
  } finally {
    await loadingTask.destroy();
  }
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Uint8Array>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new CompressPdfError("A page could not be encoded as JPEG."));
          return;
        }

        void blob.arrayBuffer().then(
          (buffer) => resolve(new Uint8Array(buffer)),
          () =>
            reject(
              new CompressPdfError("A page could not be encoded as JPEG."),
            ),
        );
      },
      "image/jpeg",
      quality,
    );
  });
}

async function loadSource(bytes: Uint8Array) {
  try {
    const document = await loadPdf(bytes);

    if (document.getPageCount() < 1) {
      throw new CompressPdfError("This PDF has no pages.");
    }

    return document;
  } catch (error) {
    throw toCompressError(error);
  }
}

function toCompressError(error: unknown) {
  if (error instanceof CompressPdfError) {
    return error;
  }

  if (error instanceof PdfPasswordProtectedError) {
    return new CompressPdfError("Unlock this PDF before compressing it.");
  }

  if (error instanceof PdfCorruptError) {
    return new CompressPdfError("This PDF could not be read.");
  }

  if (error instanceof Error && /password/i.test(error.message)) {
    return new CompressPdfError("Unlock this PDF before compressing it.");
  }

  if (error instanceof Error && error.message) {
    return new CompressPdfError(error.message);
  }

  return new CompressPdfError("This PDF could not be compressed.");
}
