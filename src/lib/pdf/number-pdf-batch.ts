import JSZip from "jszip";

import { editPdfBuffer, type PdfEditOptions } from "@/lib/pdf/edit-pdf";
import { formatBatesLabel } from "@/lib/pdf/bates-numbering";

type BatchFile = { bytes: ArrayBuffer; name: string };

export class PdfBatchCancelledError extends Error {
  constructor() {
    super("Batch numbering cancelled");
    this.name = "PdfBatchCancelledError";
  }
}

export async function numberPdfBatch(
  files: readonly BatchFile[],
  options: Extract<PdfEditOptions, { type: "page-numbers" }>,
  onProgress?: (completed: number, total: number) => void,
  isCancelled?: () => boolean,
) {
  if (files.length < 2 || options.format !== "bates") {
    throw new Error(
      "Choose at least two PDFs and Bates format for batch numbering.",
    );
  }

  const zip = new JSZip();
  let pageOffset = 0;

  for (const [index, file] of files.entries()) {
    if (isCancelled?.()) throw new PdfBatchCancelledError();
    const result = await editPdfBuffer(
      file.bytes,
      { ...options, startNumber: options.startNumber + pageOffset },
      file.name,
    );
    pageOffset += result.totalPages;
    formatBatesLabel(
      {
        prefix: options.prefix ?? "",
        padWidth: options.padWidth ?? 4,
        startNumber: options.startNumber,
      },
      pageOffset - 1,
    );
    zip.file(
      `${String(index + 1).padStart(3, "0")}-${result.filename}`,
      result.outputBytes,
    );
    onProgress?.(index + 1, files.length);
  }

  if (isCancelled?.()) throw new PdfBatchCancelledError();
  const bytes = await zip.generateAsync({ type: "uint8array" });
  return {
    fileCount: files.length,
    filename: "pdfforge-bates-numbered.zip",
    outputBytes: bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer,
    outputMimeType: "application/zip",
    totalPages: pageOffset,
  };
}
