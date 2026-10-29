import { boundedRenderScale } from "@/lib/performance/resource-limits";
import { renderPdfPage } from "@/lib/performance/page-work";
import type { PDFDocumentProxy } from "pdfjs-dist";

import type { TextRun } from "@/lib/pdf/find-pii";
import { recognizeImage } from "@/lib/scan/ocr";
import type { OcrWord } from "@/lib/scan/searchable-pdf";

export async function ocrPdfPage(
  document: PDFDocumentProxy,
  pageNumber: number,
  signal?: AbortSignal,
) {
  const page = await document.getPage(pageNumber);

  const canvas = window.document.createElement("canvas");
  try {
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: boundedRenderScale(base.width, base.height, 2),
    });
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d", { alpha: false });

    if (!context) throw new Error("Could not render the page for OCR.");

    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    await renderPdfPage(
      page,
      { canvas, canvasContext: context, viewport },
      signal,
    );
    const image = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("Could not prepare the page for OCR.")),
      );
    });
    const words = await recognizeImage(image, signal);
    return {
      pageSize: { height: canvas.height, width: canvas.width },
      runs: ocrWordsToTextRuns(words, pageNumber, canvas.height),
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    page.cleanup();
  }
}

export function ocrWordsToTextRuns(
  words: readonly OcrWord[],
  pageNumber: number,
  pageHeight: number,
): TextRun[] {
  const lines: OcrWord[][] = [];

  for (const word of [...words].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)) {
    const center = (word.y0 + word.y1) / 2;
    const line = lines.find((candidate) => {
      const first = candidate[0];
      return (
        first &&
        Math.abs(center - (first.y0 + first.y1) / 2) <=
          Math.max(4, Math.min(word.y1 - word.y0, first.y1 - first.y0) * 0.55)
      );
    });
    if (line) line.push(word);
    else lines.push([word]);
  }

  return lines.flatMap((line) => {
    line.sort((a, b) => a.x0 - b.x0);
    const baseline = pageHeight - Math.max(...line.map((word) => word.y1));

    return line.map((word, index) => {
      const next = line[index + 1];
      const charWidth = (word.x1 - word.x0) / Math.max(word.text.length, 1);
      const addSpace =
        next && next.x0 - word.x1 > Math.max(2, charWidth * 0.35);
      return {
        height: word.y1 - word.y0,
        pageNumber,
        str: word.text + (addSpace ? " " : ""),
        width: word.x1 - word.x0,
        x: word.x0,
        y: baseline,
      };
    });
  });
}
