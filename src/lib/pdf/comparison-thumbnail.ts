import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { throwIfAborted } from "@/lib/performance/job-queue";
import { renderPdfPage } from "@/lib/performance/page-work";
import {
  boundedRenderScale,
  ResourceLimitError,
} from "@/lib/performance/resource-limits";

const thumbnailEdge = 160;
const grid = 32;
export type ScanThumbnail = { cells: Float32Array; aspect: number };

/** A small grid of local brightness averages. Centering and normalizing it
 * makes ordinary differences in scanner exposure less important than layout. */
export function describeScan(
  image: Pick<ImageData, "data" | "width" | "height">,
): ScanThumbnail | null {
  const { width, height, data } = image;
  if (width < grid || height < grid) return null;
  const cells = new Float32Array(grid * grid);
  let sum = 0;
  // Ignore narrow scanner shadows at the very edge of the sheet.
  const marginX = Math.floor(width * 0.025);
  const marginY = Math.floor(height * 0.025);
  for (let y = 0; y < grid; y++) {
    const top = marginY + Math.floor((y * (height - 2 * marginY)) / grid);
    const bottom = Math.max(
      top + 1,
      marginY + Math.floor(((y + 1) * (height - 2 * marginY)) / grid),
    );
    for (let x = 0; x < grid; x++) {
      const left = marginX + Math.floor((x * (width - 2 * marginX)) / grid);
      const right = Math.max(
        left + 1,
        marginX + Math.floor(((x + 1) * (width - 2 * marginX)) / grid),
      );
      let light = 0;
      for (let py = top; py < bottom; py++) {
        for (let px = left; px < right; px++) {
          const p = 4 * (py * width + px);
          light += (data[p] + 2 * data[p + 1] + data[p + 2]) / 4;
        }
      }
      const value = light / ((right - left) * (bottom - top));
      cells[y * grid + x] = value;
      sum += value;
    }
  }
  const mean = sum / cells.length;
  let energy = 0;
  for (let i = 0; i < cells.length; i++) {
    cells[i] -= mean;
    energy += cells[i] ** 2;
  }
  // Uniform sheets and faint paper texture cannot identify a page.
  if (energy < cells.length * 4) return null;
  const norm = Math.sqrt(energy);
  for (let i = 0; i < cells.length; i++) cells[i] /= norm;
  return { cells, aspect: width / height };
}

export function thumbnailSimilarity(a: ScanThumbnail, b: ScanThumbnail) {
  let correlation = 0;
  for (let i = 0; i < a.cells.length; i++)
    correlation += a.cells[i] * b.cells[i];
  const aspectAgreement =
    Math.min(a.aspect, b.aspect) / Math.max(a.aspect, b.aspect);
  return Math.round(
    100 * Math.max(0, Math.min(1, correlation)) * aspectAgreement,
  );
}

export async function readComparisonThumbnail(
  pdf: PDFDocumentProxy,
  number: number,
  signal?: AbortSignal,
) {
  throwIfAborted(signal);
  let page: PDFPageProxy | undefined;
  let canvas: HTMLCanvasElement | undefined;
  try {
    page = await pdf.getPage(number);
    throwIfAborted(signal);
    const base = page.getViewport({ scale: 1 });
    const scale = boundedRenderScale(
      base.width,
      base.height,
      thumbnailEdge / Math.max(base.width, base.height),
    );
    const viewport = page.getViewport({ scale });
    canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const context = canvas.getContext("2d", {
      alpha: false,
      willReadFrequently: true,
    });
    if (!context) return null;
    await renderPdfPage(
      page,
      { canvas, canvasContext: context, viewport, background: "white" },
      signal,
    );
    return describeScan(
      context.getImageData(0, 0, canvas.width, canvas.height),
    );
  } catch (error) {
    throwIfAborted(signal);
    if (error instanceof ResourceLimitError) throw error;
    return null;
  } finally {
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    page?.cleanup();
  }
}
