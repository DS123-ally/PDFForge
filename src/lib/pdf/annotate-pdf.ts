import {
  concatTransformationMatrix,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";

import { createOutputName } from "@/lib/files/create-output-name";
import { loadPdf } from "@/lib/pdf/load-pdf";
import { PdfPasswordProtectedError } from "@/lib/pdf/pdf-errors";
import { savePdf } from "@/lib/pdf/save-pdf";
import { createFormFontResolver, type FormFontOptions } from "./form-font";

export type AnnotationRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

type AnnotationBase = {
  id: string;
  page: number;
  rect: AnnotationRect;
};

export type PdfAnnotation = AnnotationBase &
  (
    | { kind: "text"; text: string; color: string; fontSize: number }
    | { kind: "highlight"; color: string; opacity: number }
    | {
        kind: "image" | "signature";
        bytes: Uint8Array;
        mimeType: "image/png" | "image/jpeg";
        preview: string;
      }
  );

export const annotationLimits = {
  fileBytes: 100 * 1024 * 1024,
  imageBytes: 10 * 1024 * 1024,
  imagePixels: 16_000_000,
  overlays: 200,
  pages: 300,
  textCharacters: 1000,
} as const;

export class AnnotatePdfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AnnotatePdfError";
  }
}

export function normalizeAnnotationRect(rect: AnnotationRect): AnnotationRect {
  const clamp = (value: number, minimum: number, maximum: number) =>
    Math.min(
      maximum,
      Math.max(minimum, Number.isFinite(value) ? value : minimum),
    );
  const left = clamp(rect.left, 0, 99);
  const top = clamp(rect.top, 0, 99);
  return {
    left,
    top,
    width: clamp(rect.width, 1, 100 - left),
    height: clamp(rect.height, 1, 100 - top),
  };
}

/** Coordinates refer to the visible, rotated CropBox, matching PDF.js. */
export function annotationPageGeometry(page: PDFPage) {
  const crop = page.getCropBox();
  const media = page.getMediaBox();
  const x = Math.max(crop.x, media.x);
  const y = Math.max(crop.y, media.y);
  const width = Math.min(crop.x + crop.width, media.x + media.width) - x;
  const height = Math.min(crop.y + crop.height, media.y + media.height) - y;
  const rotation = ((page.getRotation().angle % 360) + 360) % 360;
  const transforms: Record<
    number,
    [number, number, number, number, number, number]
  > = {
    0: [1, 0, 0, 1, x, y],
    90: [0, 1, -1, 0, x + width, y],
    180: [-1, 0, 0, -1, x + width, y + height],
    270: [0, -1, 1, 0, x, y + height],
  };
  const transform = transforms[rotation];
  if (
    !transform ||
    ![x, y, width, height].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0
  ) {
    throw new AnnotatePdfError(
      "This page has an unsupported page box or rotation.",
    );
  }
  return {
    width: rotation % 180 === 0 ? width : height,
    height: rotation % 180 === 0 ? height : width,
    transform,
  };
}

export async function annotatePdf(
  bytes: Uint8Array,
  annotations: readonly PdfAnnotation[],
  options: { sourceName?: string; signal?: AbortSignal } & FormFontOptions = {},
) {
  if (!bytes.length || bytes.length > annotationLimits.fileBytes) {
    throw new AnnotatePdfError("Choose a PDF smaller than 100 MB.");
  }
  if (!annotations.length || annotations.length > annotationLimits.overlays) {
    throw new AnnotatePdfError(
      "Add between 1 and 200 overlays before exporting.",
    );
  }
  const imageBytes = annotations.reduce(
    (total, item) =>
      total +
      (item.kind === "image" || item.kind === "signature"
        ? item.bytes.byteLength
        : 0),
    0,
  );
  if (imageBytes > 40 * 1024 * 1024)
    throw new AnnotatePdfError(
      "Use fewer or smaller images: combined overlay images must fit within 40 MB.",
    );
  assertActive(options.signal);
  try {
    const pdf = await loadPdf(bytes);
    if (pdf.getPageCount() < 1 || pdf.getPageCount() > annotationLimits.pages) {
      throw new AnnotatePdfError(
        "Annotation supports PDFs with 1 to 300 pages.",
      );
    }
    const resolveFont = createFormFontResolver(pdf, options);
    for (const item of annotations) {
      assertActive(options.signal);
      validateAnnotation(item, pdf.getPageCount());
      const page = pdf.getPage(item.page - 1);
      const geometry = annotationPageGeometry(page);
      const x = (item.rect.left / 100) * geometry.width;
      const width = (item.rect.width / 100) * geometry.width;
      const height = (item.rect.height / 100) * geometry.height;
      const y =
        geometry.height - (item.rect.top / 100) * geometry.height - height;
      page.pushOperators(
        pushGraphicsState(),
        concatTransformationMatrix(...geometry.transform),
      );
      if (item.kind === "highlight") {
        page.drawRectangle({
          x,
          y,
          width,
          height,
          color: hexColor(item.color),
          opacity: item.opacity,
        });
      } else if (item.kind === "text") {
        const font = await resolveFont(item.text).catch((error: unknown) => {
          throw new AnnotatePdfError(
            error instanceof Error
              ? error.message
              : "The language font could not be loaded.",
          );
        });
        const layout = fitText(item.text, font, width, height, item.fontSize);
        layout.lines.forEach((line, index) => {
          page.drawText(line, {
            x,
            y: y + height - layout.size - index * layout.size * 1.2,
            font,
            size: layout.size,
            color: hexColor(item.color),
          });
        });
      } else {
        validateAnnotationImage(item.bytes, item.mimeType);
        const image =
          item.mimeType === "image/png"
            ? await pdf.embedPng(Uint8Array.from(item.bytes))
            : await pdf.embedJpg(Uint8Array.from(item.bytes));
        if (image.width * image.height > annotationLimits.imagePixels) {
          throw new AnnotatePdfError(
            "Use an overlay image smaller than 16 megapixels.",
          );
        }
        const scale = Math.min(width / image.width, height / image.height);
        page.drawImage(image, {
          x: x + (width - image.width * scale) / 2,
          y: y + (height - image.height * scale) / 2,
          width: image.width * scale,
          height: image.height * scale,
        });
      }
      page.pushOperators(popGraphicsState());
      // Yield between overlays so cancellation and navigation remain responsive.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    assertActive(options.signal);
    const output = await savePdf(pdf);
    assertActive(options.signal);
    return {
      bytes: output,
      filename: createOutputName(options.sourceName ?? "document.pdf", {
        suffix: "annotated",
      }),
      overlayCount: annotations.length,
      pageCount: pdf.getPageCount(),
    };
  } catch (error) {
    if (
      error instanceof AnnotatePdfError ||
      (error instanceof Error && error.name === "AbortError")
    )
      throw error;
    if (error instanceof PdfPasswordProtectedError)
      throw new AnnotatePdfError("Unlock this PDF before adding overlays.");
    throw new AnnotatePdfError(
      "This PDF or overlay could not be exported. Try a standard PDF and PNG or JPEG images.",
    );
  }
}

function validateAnnotation(item: PdfAnnotation, pages: number) {
  if (!Number.isInteger(item.page) || item.page < 1 || item.page > pages)
    throw new AnnotatePdfError("Choose an existing page for every overlay.");
  const { left, top, width, height } = item.rect;
  if (
    ![left, top, width, height].every(Number.isFinite) ||
    left < 0 ||
    top < 0 ||
    width <= 0 ||
    height <= 0 ||
    left + width > 100.001 ||
    top + height > 100.001
  ) {
    throw new AnnotatePdfError("Keep each overlay box inside the page.");
  }
  if (item.kind === "text") {
    if (
      !item.text.trim() ||
      item.text.length > annotationLimits.textCharacters ||
      !Number.isFinite(item.fontSize) ||
      item.fontSize < 6 ||
      item.fontSize > 96
    ) {
      throw new AnnotatePdfError(
        "Use 1 to 1000 text characters and a font size from 6 to 96 points.",
      );
    }
    hexColor(item.color);
  } else if (item.kind === "highlight") {
    hexColor(item.color);
    if (
      !Number.isFinite(item.opacity) ||
      item.opacity < 0.05 ||
      item.opacity > 0.8
    )
      throw new AnnotatePdfError("Highlight opacity must be from 5% to 80%.");
  } else if (item.kind !== "image" && item.kind !== "signature") {
    throw new AnnotatePdfError("This overlay type is unsupported.");
  }
}

/** Read image headers before decoding to bound decoded pixel memory. */
export function validateAnnotationImage(bytes: Uint8Array, mimeType: string) {
  if (!bytes.length || bytes.length > annotationLimits.imageBytes)
    throw new AnnotatePdfError("Choose a PNG or JPEG smaller than 10 MB.");
  let width = 0;
  let height = 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    mimeType === "image/png" &&
    bytes.length >= 24 &&
    [137, 80, 78, 71, 13, 10, 26, 10].every(
      (value, index) => bytes[index] === value,
    )
  ) {
    width = view.getUint32(16);
    height = view.getUint32(20);
  } else if (
    mimeType === "image/jpeg" &&
    bytes[0] === 255 &&
    bytes[1] === 216
  ) {
    let offset = 2;
    while (offset + 8 < bytes.length) {
      if (bytes[offset] !== 255) break;
      const marker = bytes[offset + 1];
      if (marker === 0xd9 || marker === 0xda) break;
      const length = view.getUint16(offset + 2);
      if (length < 2 || offset + 2 + length > bytes.length) break;
      if (
        [
          0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd,
          0xce, 0xcf,
        ].includes(marker)
      ) {
        height = view.getUint16(offset + 5);
        width = view.getUint16(offset + 7);
        break;
      }
      offset += 2 + length;
    }
  }
  if (!width || !height || width * height > annotationLimits.imagePixels)
    throw new AnnotatePdfError(
      "Use a valid PNG or JPEG smaller than 16 megapixels.",
    );
  return { width, height };
}

function hexColor(value: string) {
  if (!/^#[\da-f]{6}$/i.test(value))
    throw new AnnotatePdfError("Choose a valid overlay color.");
  return rgb(
    parseInt(value.slice(1, 3), 16) / 255,
    parseInt(value.slice(3, 5), 16) / 255,
    parseInt(value.slice(5, 7), 16) / 255,
  );
}

function fitText(
  text: string,
  font: PDFFont,
  width: number,
  height: number,
  desired: number,
) {
  try {
    font.encodeText(text.replace(/[\r\n\t]/g, " "));
  } catch {
    throw new AnnotatePdfError(
      "The selected font could not encode this text. Choose a font that supports the language.",
    );
  }
  for (let size = desired; size >= 4; size -= 0.5) {
    const lines: string[] = [];
    for (const paragraph of text.replace(/\r/g, "").split("\n")) {
      let line = "";
      for (const character of paragraph.replace(/\t/g, "    ")) {
        if (line && font.widthOfTextAtSize(line + character, size) > width) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
      lines.push(line);
    }
    if (
      lines.every((line) => font.widthOfTextAtSize(line, size) <= width) &&
      lines.length * size * 1.2 <= height
    )
      return { lines, size };
  }
  throw new AnnotatePdfError(
    "The text does not fit. Enlarge its box or shorten the text.",
  );
}

function assertActive(signal?: AbortSignal) {
  if (signal?.aborted)
    throw new DOMException("Annotation export cancelled.", "AbortError");
}
