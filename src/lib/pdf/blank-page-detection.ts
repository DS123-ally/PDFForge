import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from "pdfjs-dist";

export type BlankPageScanResult = {
  candidatePageNumbers: number[];
  checked: number;
  failed: number;
};

export function isLikelyBlankImage(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
) {
  if (width < 1 || height < 1 || pixels.length < width * height * 4) {
    return false;
  }

  // Scanner edges can be shaded even when the sheet itself is empty.
  const left = Math.floor(width * 0.03);
  const top = Math.floor(height * 0.03);
  const right = Math.max(left + 1, Math.ceil(width * 0.97));
  const bottom = Math.max(top + 1, Math.ceil(height * 0.97));
  const total = (right - left) * (bottom - top);
  const allowedMarks = Math.max(8, Math.floor(total * 0.001));
  let marked = 0;

  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const offset = (y * width + x) * 4;
      const red = pixels[offset] ?? 255;
      const green = pixels[offset + 1] ?? 255;
      const blue = pixels[offset + 2] ?? 255;
      const lightness = red * 0.2126 + green * 0.7152 + blue * 0.0722;
      const colorRange =
        Math.max(red, green, blue) - Math.min(red, green, blue);

      if (lightness < 215 || (colorRange > 40 && lightness < 245)) {
        marked += 1;
        if (marked > allowedMarks) return false;
      }
    }
  }

  return true;
}

export async function scanLikelyBlankPages(
  pdf: PDFDocumentProxy,
  pageNumbers: readonly number[],
  onProgress: (checked: number) => void,
  signal: AbortSignal,
): Promise<BlankPageScanResult> {
  const result: BlankPageScanResult = {
    candidatePageNumbers: [],
    checked: 0,
    failed: 0,
  };

  for (const pageNumber of pageNumbers) {
    if (signal.aborted) throw new DOMException("Scan cancelled", "AbortError");

    try {
      const page = await pdf.getPage(pageNumber);
      try {
        if (await isLikelyBlankPage(page, signal)) {
          result.candidatePageNumbers.push(pageNumber);
        }
      } finally {
        page.cleanup();
      }
    } catch (error) {
      if (signal.aborted) throw error;
      result.failed += 1;
    }

    result.checked += 1;
    onProgress(result.checked);
  }

  return result;
}

async function isLikelyBlankPage(page: PDFPageProxy, signal: AbortSignal) {
  const [text, annotations] = await Promise.all([
    page.getTextContent(),
    page.getAnnotations({ intent: "display" }),
  ]);
  if (
    text.items.some((item) => "str" in item && item.str.trim()) ||
    annotations.length > 0
  ) {
    return false;
  }

  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({
    scale: 220 / Math.max(base.width, base.height),
  });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Canvas is unavailable.");
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);

  let task: RenderTask | null = null;
  const cancelRender = () => task?.cancel();
  signal.addEventListener("abort", cancelRender, { once: true });

  try {
    if (signal.aborted) throw new DOMException("Scan cancelled", "AbortError");
    task = page.render({ canvas, canvasContext: context, viewport });
    await task.promise;
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    return isLikelyBlankImage(image.data, canvas.width, canvas.height);
  } finally {
    signal.removeEventListener("abort", cancelRender);
    canvas.width = 0;
    canvas.height = 0;
  }
}
