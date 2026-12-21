import { PDFDocument } from "pdf-lib";
import { createOutputName } from "@/lib/files/create-output-name";
import { getPdfJs } from "@/lib/pdf/pdfjs";
import {
  pageCheckpoint,
  renderPdfPage,
  type PageWorkOptions,
} from "@/lib/performance/page-work";
import {
  assertOutputBudget,
  boundedRenderScale,
  resourceCheckpoint,
} from "@/lib/performance/resource-limits";
import type { LocalTranslator } from "@/lib/pdf/local-translator";

export const maxTranslationPages = 20;
export const maxTranslationBytes = 25 * 1024 * 1024;

export type TranslationRun = {
  text: string;
  x: number;
  baseline: number;
  width: number;
  height: number;
  rtl?: boolean;
};

/** Keep nearby text together, without merging distant columns or mixed sizes. */
export function groupTranslationRuns(runs: readonly TranslationRun[]) {
  const lines: TranslationRun[] = [];
  for (const run of runs) {
    const previous = lines.at(-1);
    const tolerance = run.height * 0.25;
    const gap = previous
      ? run.rtl
        ? previous.x - (run.x + run.width)
        : run.x - (previous.x + previous.width)
      : Infinity;
    if (
      previous &&
      previous.rtl === run.rtl &&
      Math.abs(previous.baseline - run.baseline) <= tolerance &&
      Math.abs(previous.height - run.height) <= tolerance &&
      gap >= -tolerance &&
      gap <= run.height * 0.8
    ) {
      const left = Math.min(previous.x, run.x);
      previous.width =
        Math.max(previous.x + previous.width, run.x + run.width) - left;
      previous.x = left;
      const space =
        gap > run.height * 0.12 &&
        !/\s$/.test(previous.text) &&
        !/^\s/.test(run.text)
          ? " "
          : "";
      previous.text += space + run.text;
    } else {
      lines.push({ ...run });
    }
  }
  return lines.filter((line) => line.text.trim());
}

function paintTranslation(
  context: CanvasRenderingContext2D,
  line: TranslationRun,
  text: string,
  rtl: boolean,
) {
  const canvas = context.canvas;
  const x = Math.max(0, Math.floor(line.x));
  const top = Math.max(0, Math.floor(line.baseline - line.height));
  const right = Math.min(canvas.width, Math.ceil(line.x + line.width));
  const bottom = Math.min(
    canvas.height,
    Math.ceil(line.baseline + line.height * 0.24),
  );
  if (right <= x || bottom <= top) return false;
  // Sample just above the text box to retain a nearby flat background.
  const pixel = context.getImageData(
    Math.floor((x + right - 1) / 2),
    Math.max(0, top - 1),
    1,
    1,
  ).data;
  const [r, g, b] = pixel;
  const luminance = (r * 299 + g * 587 + b * 114) / 1000;
  context.save();
  context.beginPath();
  context.rect(x, top, right - x, bottom - top);
  context.clip();
  context.fillStyle = `rgb(${r}, ${g}, ${b})`;
  context.fillRect(x, top, right - x, bottom - top);
  context.fillStyle = luminance > 128 ? "#111111" : "#ffffff";
  context.textBaseline = "alphabetic";
  context.direction = rtl ? "rtl" : "ltr";
  context.textAlign = rtl ? "right" : "left";
  const availableWidth = right - x;
  let size = line.height;
  context.font = `${size}px "Noto Sans", Arial, sans-serif`;
  const measured = context.measureText(text).width;
  if (measured > availableWidth) {
    size = Math.max(line.height * 0.65, (size * availableWidth) / measured);
    context.font = `${size}px "Noto Sans", Arial, sans-serif`;
  }
  context.fillText(text, rtl ? right : x, line.baseline, availableWidth);
  context.restore();
  return true;
}

function pngBytes(canvas: HTMLCanvasElement) {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob)
        reject(new Error("The translated page could not be exported."));
      else blob.arrayBuffer().then(resolve, reject);
    }, "image/png");
  });
}

export async function translatePdf(
  file: File,
  translator: LocalTranslator,
  options: PageWorkOptions & { targetLanguage: string },
) {
  if (file.size > maxTranslationBytes)
    throw new Error("Choose a PDF smaller than 25 MB.");
  const pdfjs = await getPdfJs();
  const loading = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    disableAutoFetch: true,
    disableStream: true,
    useWorkerFetch: false,
  });
  try {
    const source = await loading.promise;
    if (source.numPages > maxTranslationPages)
      throw new Error(
        "Translate up to 20 pages at a time. Split larger PDFs first.",
      );
    const output = await PDFDocument.create();
    const rtl = ["ar", "he", "ur", "fa"].includes(options.targetLanguage);
    let translatedLines = 0;
    let translatedPages = 0;
    let skippedRuns = 0;
    let totalBytes = 0;
    for (let number = 1; number <= source.numPages; number++) {
      await pageCheckpoint(
        options,
        number - 1,
        source.numPages,
        `Translating page ${number} of ${source.numPages}`,
      );
      const page = await source.getPage(number);
      const canvas = globalThis.document.createElement("canvas");
      try {
        const base = page.getViewport({ scale: 1 });
        const scale = boundedRenderScale(base.width, base.height, 2);
        const viewport = page.getViewport({ scale });
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));
        const context = canvas.getContext("2d", {
          alpha: false,
          willReadFrequently: true,
        });
        if (!context) throw new Error("This browser cannot render PDF pages.");
        context.fillStyle = "white";
        context.fillRect(0, 0, canvas.width, canvas.height);
        await renderPdfPage(
          page,
          { canvas, canvasContext: context, viewport },
          options.signal,
        );
        const content = await page.getTextContent();
        const runs: TranslationRun[] = [];
        for (const item of content.items) {
          if (!("str" in item) || !item.str.trim()) continue;
          const matrix = pdfjs.Util.transform(
            viewport.transform,
            item.transform,
          );
          const height = Math.hypot(matrix[2], matrix[3]);
          const width = item.width * scale;
          if (
            item.dir === "ttb" ||
            matrix[0] <= 0 ||
            Math.abs(matrix[1]) > height * 0.1 ||
            height <= 0 ||
            width <= 0
          ) {
            skippedRuns++;
            continue;
          }
          runs.push({
            text: item.str,
            x: matrix[4],
            baseline: matrix[5],
            width,
            height,
            rtl: item.dir === "rtl",
          });
        }
        const lines = groupTranslationRuns(runs);
        let processed = 0;
        for (const line of lines) {
          resourceCheckpoint(options.signal);
          const text = (
            await translator.translate(line.text.trim(), {
              signal: options.signal,
            })
          ).trim();
          resourceCheckpoint(options.signal);
          if (!text)
            throw new Error("The browser returned empty translated text.");
          if (
            text === line.text.trim() ||
            paintTranslation(context, line, text, rtl)
          ) {
            translatedLines++;
            processed++;
          } else {
            skippedRuns++;
          }
        }
        if (processed) translatedPages++;
        const bytes = await pngBytes(canvas);
        totalBytes += bytes.byteLength;
        assertOutputBudget(totalBytes);
        const image = await output.embedPng(bytes);
        output.addPage([base.width, base.height]).drawImage(image, {
          x: 0,
          y: 0,
          width: base.width,
          height: base.height,
        });
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }
    }
    if (!translatedLines)
      throw new Error(
        "No supported selectable text was found. Scanned pages require OCR before translation.",
      );
    await pageCheckpoint(
      options,
      source.numPages,
      source.numPages,
      "Saving translated PDF",
    );
    const bytes = await output.save();
    assertOutputBudget(bytes.byteLength);
    return {
      bytes,
      filename: createOutputName(file.name, {
        suffix: `translated-${options.targetLanguage}`,
      }),
      pageCount: source.numPages,
      translatedPages,
      skippedRuns,
    };
  } finally {
    await loading.destroy();
  }
}
