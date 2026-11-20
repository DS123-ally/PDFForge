import {
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFStream,
  type PDFDocument,
} from "pdf-lib";
import {
  getResourceLimits,
  ResourceLimitError,
  type ResourceLimits,
} from "@/lib/performance/resource-limits";
import type { LocalJobKind } from "@/lib/performance/job-queue";
import type { OfficeFontReport } from "@/lib/convert/office-fonts";

export type FilePreflight = {
  kind: "pdf" | "image" | "office" | "other";
  bytes: number;
  pages: number | null;
  maxPageArea: number;
  totalPageArea: number;
  largestImagePixels: number;
  imageCount: number;
  unpackedBytes?: number;
  officeFonts?: OfficeFontReport;
  encrypted?: boolean;
};
const inspected = new WeakMap<File, FilePreflight>();
export const rememberPreflight = (file: File, facts: FilePreflight) =>
  inspected.set(file, facts);
export const getFilePreflight = (file: File) => inspected.get(file);

export function inspectPdfResources(
  document: PDFDocument,
  bytes: number,
  limits: ResourceLimits,
): FilePreflight {
  const pages = document.getPages();
  if (!pages.length || pages.length > limits.maxPages)
    throw new ResourceLimitError(
      `Choose a PDF with 1 to ${limits.maxPages} pages. Split larger documents before processing.`,
    );
  let maxPageArea = 0;
  let totalPageArea = 0;
  for (const page of pages) {
    const { width, height } = page.getSize();
    if (
      ![width, height].every(
        (value) => Number.isFinite(value) && value > 0 && value <= 1_000_000,
      )
    )
      throw new ResourceLimitError(
        "This PDF declares an invalid or extreme page size. Repair it before processing.",
      );
    maxPageArea = Math.max(maxPageArea, width * height);
    totalPageArea += width * height;
  }
  let largestImagePixels = 0;
  let imageCount = 0;
  for (const [, object] of document.context.enumerateIndirectObjects()) {
    if (
      !(object instanceof PDFRawStream || object instanceof PDFStream) ||
      object.dict.get(PDFName.of("Subtype")) !== PDFName.of("Image")
    )
      continue;
    imageCount += 1;
    const width = object.dict
      .lookupMaybe(PDFName.of("Width"), PDFNumber)
      ?.asNumber();
    const height = object.dict
      .lookupMaybe(PDFName.of("Height"), PDFNumber)
      ?.asNumber();
    if (
      !width ||
      !height ||
      !Number.isFinite(width * height) ||
      width < 1 ||
      height < 1
    )
      throw new ResourceLimitError(
        "An image in this PDF has unreadable dimensions. Repair or replace the PDF before processing.",
      );
    largestImagePixels = Math.max(largestImagePixels, width * height);
    if (largestImagePixels > limits.imagePixels)
      throw new ResourceLimitError(
        `An embedded image exceeds the ${Math.round(limits.imagePixels / 1_000_000)} megapixel decode limit. Resize the source image or split and simplify the PDF.`,
      );
  }
  return {
    kind: "pdf",
    bytes,
    pages: pages.length,
    maxPageArea,
    totalPageArea,
    largestImagePixels,
    imageCount,
  };
}

/** Read declared dimensions before browser image decoders allocate their bitmap. */
export function inspectImageHeader(
  bytes: Uint8Array,
  fileBytes: number,
  limits: ResourceLimits,
): FilePreflight {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0;
  let height = 0;
  if (
    bytes.length >= 24 &&
    [137, 80, 78, 71, 13, 10, 26, 10].every(
      (value, index) => bytes[index] === value,
    )
  ) {
    width = view.getUint32(16);
    height = view.getUint32(20);
  } else if (bytes[0] === 255 && bytes[1] === 216) {
    let offset = 2;
    while (offset + 8 < bytes.length) {
      if (bytes[offset] !== 255) break;
      const marker = bytes[offset + 1];
      if (marker === 0xda || marker === 0xd9) break;
      const length = view.getUint16(offset + 2);
      if (length < 2 || offset + length + 2 > bytes.length) break;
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
      offset += length + 2;
    }
  }
  if (!width || !height || width * height > limits.imagePixels)
    throw new ResourceLimitError(
      `Use a readable PNG or JPEG with no more than ${Math.round(limits.imagePixels / 1_000_000)} megapixels. Resize larger images first.`,
    );
  return {
    kind: "image",
    bytes: fileBytes,
    pages: 1,
    maxPageArea: width * height,
    totalPageArea: width * height,
    largestImagePixels: width * height,
    imageCount: 1,
  };
}

/** Inspect Office ZIP directory sizes without inflating any document content. */
export function inspectOfficeArchive(
  bytes: Uint8Array,
  limits: ResourceLimits,
): FilePreflight {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (
    let offset = bytes.length - 22;
    offset >= Math.max(0, bytes.length - 65557);
    offset -= 1
  )
    if (
      view.getUint32(offset, true) === 0x06054b50 &&
      offset + 22 + view.getUint16(offset + 20, true) === bytes.length
    ) {
      end = offset;
      break;
    }
  if (end < 0)
    throw new ResourceLimitError(
      "This Office file has no readable ZIP directory. Export a fresh copy from the source application.",
    );
  const count = view.getUint16(end + 10, true);
  const directorySize = view.getUint32(end + 12, true);
  if (
    view.getUint16(end + 4, true) ||
    view.getUint16(end + 6, true) ||
    view.getUint16(end + 8, true) !== count
  )
    throw new ResourceLimitError(
      "Multi-volume Office archives are not supported. Export a fresh copy.",
    );
  let offset = view.getUint32(end + 16, true);
  if (
    !count ||
    count > 5000 ||
    offset === 0xffffffff ||
    directorySize === 0xffffffff ||
    offset + directorySize > end
  )
    throw new ResourceLimitError(
      "This Office archive is too complex for local conversion. Export a smaller document.",
    );
  let unpackedBytes = 0;
  for (let index = 0; index < count; index += 1) {
    if (
      offset + 46 > bytes.length ||
      view.getUint32(offset, true) !== 0x02014b50
    )
      throw new ResourceLimitError(
        "This Office file has an unreadable ZIP directory.",
      );
    const size = view.getUint32(offset + 24, true);
    unpackedBytes += size;
    if (size === 0xffffffff || unpackedBytes > limits.workingBytes / 2)
      throw new ResourceLimitError(
        "This Office document expands beyond the local memory budget. Remove large images or split it in the source application.",
      );
    offset +=
      46 +
      view.getUint16(offset + 28, true) +
      view.getUint16(offset + 30, true) +
      view.getUint16(offset + 32, true);
  }
  if (offset > end)
    throw new ResourceLimitError(
      "This Office file has an unreadable ZIP directory.",
    );
  return {
    kind: "office",
    bytes: bytes.byteLength,
    pages: null,
    maxPageArea: 0,
    totalPageArea: 0,
    largestImagePixels: 0,
    imageCount: 0,
    unpackedBytes,
  };
}

export function assessWorkload(
  files: readonly File[],
  kind: LocalJobKind = "pdf",
  limits = getResourceLimits(),
) {
  const inputBytes = files.reduce((sum, file) => sum + file.size, 0);
  const facts = files.map((file) => getFilePreflight(file));
  const pages = facts.reduce((sum, entry) => sum + (entry?.pages ?? 0), 0);
  const raster = [
    "render",
    "ocr",
    "conversion",
    "annotation",
    "compare",
  ].includes(kind);
  const canvasPixels = raster
    ? Math.min(
        limits.canvasPixels,
        Math.max(0, ...facts.map((entry) => (entry?.maxPageArea ?? 0) * 4)),
      )
    : 0;
  const imagePixels = raster
    ? Math.max(0, ...facts.map((entry) => entry?.largestImagePixels ?? 0))
    : 0;
  const unpacked = Math.max(
    0,
    ...facts.map((entry) => entry?.unpackedBytes ?? 0),
  );
  const estimateBytes =
    inputBytes * 3 +
    unpacked * 2 +
    canvasPixels * 12 +
    imagePixels * 4 +
    (kind === "ocr" || kind === "conversion" ? 64 : 16) * 1024 * 1024;
  return {
    inputBytes,
    pages,
    estimateBytes,
    budgetBytes: limits.workingBytes,
    blocked: estimateBytes > limits.workingBytes,
    knownFiles: facts.filter(Boolean).length,
    largestImagePixels: Math.max(
      0,
      ...facts.map((entry) => entry?.largestImagePixels ?? 0),
    ),
  };
}

export function assertWorkload(
  files: readonly File[],
  kind: LocalJobKind,
  limits = getResourceLimits(),
) {
  const result = assessWorkload(files, kind, limits);
  if (result.pages > limits.maxPages)
    throw new ResourceLimitError(
      `This job contains more than ${limits.maxPages} pages. Split it into smaller jobs and retry.`,
    );
  if (result.blocked)
    throw new ResourceLimitError(
      `Estimated working memory (${Math.ceil(result.estimateBytes / 1024 / 1024)} MB) exceeds this browser's ${Math.round(result.budgetBytes / 1024 / 1024)} MB job budget. Select fewer files, resize images, or split the document and retry.`,
    );
  return result;
}
