import { loadPdf } from "@/lib/pdf/load-pdf";
import { PdfPasswordProtectedError } from "@/lib/pdf/pdf-errors";
import {
  inspectImageHeader,
  inspectOfficeArchive,
  inspectPdfResources,
  type FilePreflight,
} from "@/lib/performance/preflight";
import type { ResourceLimits } from "@/lib/performance/resource-limits";

export async function inspectFile(
  file: File,
  kind: FilePreflight["kind"],
  limits: ResourceLimits,
  allowProtected = false,
): Promise<FilePreflight> {
  if (kind === "pdf") {
    try {
      return inspectPdfResources(await loadPdf(file), file.size, limits);
    } catch (error) {
      if (allowProtected && error instanceof PdfPasswordProtectedError)
        return {
          kind,
          bytes: file.size,
          pages: null,
          encrypted: true,
          maxPageArea: 0,
          totalPageArea: 0,
          largestImagePixels: 0,
          imageCount: 0,
        };
      throw error;
    }
  }
  if (kind === "image")
    return inspectImageHeader(
      new Uint8Array(await file.slice(0, 1024 * 1024).arrayBuffer()),
      file.size,
      limits,
    );
  if (kind === "office") {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const facts = inspectOfficeArchive(bytes, limits);
    try {
      const { inspectOfficeFonts } =
        await import("@/lib/convert/office-font-preflight");
      return { ...facts, officeFonts: await inspectOfficeFonts(bytes) };
    } catch {
      return { ...facts, officeFonts: { missing: [], complete: false } };
    }
  }
  return {
    kind,
    bytes: file.size,
    pages: null,
    maxPageArea: 0,
    totalPageArea: 0,
    largestImagePixels: 0,
    imageCount: 0,
  };
}
