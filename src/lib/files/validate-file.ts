import { FilePipelineError } from "@/lib/files/file-errors";
import {
  PdfCorruptError,
  PdfPasswordProtectedError,
} from "@/lib/pdf/pdf-errors";
import { preflightFile } from "@/lib/performance/preflight-client";
import { isJobCancelled, throwIfAborted } from "@/lib/performance/job-queue";
import { ResourceLimitError } from "@/lib/performance/resource-limits";

export type AcceptedFileType =
  "any" | "csv" | "docx" | "image" | "markdown" | "pdf" | "pptx" | "xlsx";

export type FileValidationOptions = {
  acceptedTypes?: readonly AcceptedFileType[];
  allowPasswordProtected?: boolean;
  existingFingerprints?: ReadonlySet<string>;
  fingerprintForFile?: (file: File) => string;
  maxFileSizeBytes?: number;
  signal?: AbortSignal;
  onProgress?: (completed: number, total: number, message: string) => void;
  onWaiting?: () => void;
};

export type ValidatedFile = {
  file: File;
  fingerprint: string;
  isPasswordProtected?: boolean;
  pageCount?: number;
};

export const defaultMaxFileSizeBytes = 100 * 1024 * 1024;

export function createFileFingerprint(file: File) {
  return `${file.name.toLowerCase()}::${file.size}::${file.lastModified}`;
}

export function getAcceptAttribute(acceptedTypes: readonly AcceptedFileType[]) {
  if (acceptedTypes.includes("any")) {
    return "";
  }

  const accepts = new Set<string>();

  if (acceptedTypes.includes("pdf")) {
    accepts.add(".pdf");
    accepts.add("application/pdf");
  }

  if (acceptedTypes.includes("image")) {
    accepts.add(".jpg");
    accepts.add(".jpeg");
    accepts.add(".png");
    accepts.add("image/jpeg");
    accepts.add("image/png");
  }

  if (acceptedTypes.includes("docx")) {
    accepts.add(".docx");
    accepts.add(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
  }

  if (acceptedTypes.includes("xlsx")) {
    accepts.add(".xlsx");
    accepts.add(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
  }

  if (acceptedTypes.includes("pptx")) {
    accepts.add(".pptx");
    accepts.add(
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    );
  }

  if (acceptedTypes.includes("markdown")) {
    accepts.add(".md");
    accepts.add(".markdown");
    accepts.add("text/markdown");
  }

  if (acceptedTypes.includes("csv")) {
    accepts.add(".csv");
    accepts.add("text/csv");
  }

  return Array.from(accepts).join(",");
}

export async function validateFile(
  file: File,
  options: FileValidationOptions = {},
): Promise<ValidatedFile> {
  const acceptedTypes = options.acceptedTypes ?? ["pdf"];
  const maxFileSizeBytes = options.maxFileSizeBytes ?? defaultMaxFileSizeBytes;
  const fingerprint =
    options.fingerprintForFile?.(file) ?? createFileFingerprint(file);
  throwIfAborted(options.signal);

  if (options.existingFingerprints?.has(fingerprint)) {
    throw new FilePipelineError("duplicate_file");
  }

  if (file.size === 0 && !acceptedTypes.includes("any")) {
    throw new FilePipelineError("empty_file");
  }

  if (file.size > maxFileSizeBytes) {
    throw new FilePipelineError(
      "file_too_large",
      `This file is larger than ${formatLimit(maxFileSizeBytes)}.`,
    );
  }

  if (
    !acceptedTypes.includes("any") &&
    !isAcceptedFileType(file, acceptedTypes)
  ) {
    throw new FilePipelineError("unsupported_type");
  }

  if (isOfficeFile(file) && !(await hasZipHeader(file))) {
    throw new FilePipelineError(
      "invalid_document",
      "This file is not a valid Office document.",
    );
  }

  const pdfDetails =
    !acceptedTypes.includes("any") && isPdfFile(file)
      ? await validatePdfFile(file, options)
      : undefined;

  if (
    !acceptedTypes.includes("any") &&
    !pdfDetails &&
    (matchesAcceptedType(file, "image") || isOfficeFile(file))
  ) {
    try {
      await preflightFile(
        file,
        matchesAcceptedType(file, "image") ? "image" : "office",
        options,
      );
    } catch (error) {
      if (isJobCancelled(error)) throw error;
      throw error instanceof FilePipelineError
        ? error
        : new FilePipelineError(
            "resource_limit",
            error instanceof ResourceLimitError ? error.message : undefined,
          );
    }
  }

  return {
    file,
    fingerprint,
    isPasswordProtected: pdfDetails?.isPasswordProtected,
    pageCount: pdfDetails?.pageCount,
  };
}

export async function validateFiles(
  files: readonly File[],
  options: FileValidationOptions = {},
) {
  const valid: ValidatedFile[] = [];
  const errors: Array<{ file: File; error: FilePipelineError }> = [];
  const fingerprints = new Set(options.existingFingerprints);

  for (const file of files) {
    throwIfAborted(options.signal);
    options.onProgress?.(
      valid.length + errors.length,
      files.length,
      "Checking file dimensions and memory demand locally",
    );
    try {
      const result = await validateFile(file, {
        ...options,
        existingFingerprints: fingerprints,
      });
      fingerprints.add(result.fingerprint);
      valid.push(result);
    } catch (error) {
      if (isJobCancelled(error)) throw error;
      errors.push({
        file,
        error:
          error instanceof FilePipelineError
            ? error
            : new FilePipelineError("read_failed"),
      });
    }
  }

  return { valid, errors };
}

function isAcceptedFileType(
  file: File,
  acceptedTypes: readonly AcceptedFileType[],
) {
  return acceptedTypes.some((type) => matchesAcceptedType(file, type));
}

function matchesAcceptedType(file: File, type: AcceptedFileType) {
  const name = file.name.toLowerCase();

  if (type === "any") {
    return true;
  }

  if (type === "pdf") {
    return isPdfFile(file);
  }

  if (type === "image") {
    return isImageFile(file);
  }

  if (type === "docx") {
    return name.endsWith(".docx");
  }

  if (type === "xlsx") {
    return name.endsWith(".xlsx");
  }

  if (type === "pptx") {
    return name.endsWith(".pptx");
  }

  if (type === "markdown") {
    return name.endsWith(".md") || name.endsWith(".markdown");
  }

  return name.endsWith(".csv");
}

function isOfficeFile(file: File) {
  return /\.(docx|xlsx|pptx)$/i.test(file.name);
}

async function hasZipHeader(file: File) {
  const header = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  return header[0] === 0x50 && header[1] === 0x4b;
}

function isPdfFile(file: File) {
  return (
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
  );
}

function isImageFile(file: File) {
  const name = file.name.toLowerCase();
  return (
    file.type === "image/png" ||
    file.type === "image/jpeg" ||
    name.endsWith(".png") ||
    name.endsWith(".jpg") ||
    name.endsWith(".jpeg")
  );
}

async function validatePdfFile(file: File, options: FileValidationOptions) {
  const header = await file.slice(0, 5).text();

  if (header !== "%PDF-") {
    throw new FilePipelineError("invalid_pdf");
  }

  try {
    const facts = await preflightFile(file, "pdf", {
      ...options,
      allowProtected: options.allowPasswordProtected,
    });
    return {
      isPasswordProtected: facts.encrypted ?? false,
      pageCount: facts.pages ?? undefined,
    };
  } catch (error) {
    if (isJobCancelled(error) || error instanceof FilePipelineError)
      throw error;
    if (error instanceof ResourceLimitError)
      throw new FilePipelineError("resource_limit", error.message);
    if (error instanceof PdfPasswordProtectedError) {
      if (options.allowPasswordProtected) {
        return { isPasswordProtected: true };
      }

      throw new FilePipelineError("password_protected_pdf");
    }

    if (error instanceof PdfCorruptError) {
      throw new FilePipelineError("invalid_pdf");
    }

    throw new FilePipelineError("read_failed");
  }
}

function formatLimit(bytes: number) {
  const megabytes = bytes / 1024 / 1024;

  if (megabytes >= 1) {
    return `${Math.round(megabytes)} MB`;
  }

  return `${bytes} bytes`;
}
