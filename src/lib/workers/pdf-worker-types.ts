import type { PdfEditOptions } from "@/lib/pdf/edit-pdf";
import type { PacketOptions } from "@/lib/pdf/document-packet";
import type { RecipeIntegrityTrail } from "@/lib/recipes/recipe-integrity";
import type {
  ImageFitMode,
  ImageOrientation,
  ImagePageSize,
} from "@/lib/pdf/image-layout";
import type { RecipeStep } from "@/lib/recipes/recipe";
import type { RedactionCheckResult } from "@/lib/pdf/redaction-check";
import type { OutputCheckReport } from "@/lib/pdf/output-check-report";

export type PdfWorkerFile = {
  id: string;
  name: string;
  size: number;
  bytes: ArrayBuffer;
};

export type PdfWorkerOperation =
  | "prepare"
  | "merge"
  | "document-packet"
  | "split"
  | "organize"
  | "images-to-pdf"
  | "edit-pdf"
  | "protect-pdf"
  | "unlock-pdf"
  | "flatten-pdf"
  | "sanitize-pdf"
  | "recipe";

export type PdfWorkerSplitOptions = {
  mode: "extract" | "ranges" | "every-page";
  ranges?: string;
};

export type PdfWorkerOrganizePage = {
  id: string;
  pageNumber: number;
  rotation: number;
};

export type PdfWorkerOptions = {
  packet?: PacketOptions;
  editPdf?: PdfEditOptions;
  flattenPdf?: Record<string, never>;
  passwordPdf?: {
    password: string;
  };
  sanitizePdf?: {
    dropAttachments: boolean;
    dropJavascript: boolean;
    flattenForms: boolean;
    stripFormValues: boolean;
    stripImageExif: boolean;
    stripMetadata: boolean;
  };
  imagesToPdf?: {
    fit: ImageFitMode;
    images: Array<{
      height: number;
      id: string;
      mimeType: string;
      width: number;
    }>;
    margin: number;
    orientation: ImageOrientation;
    pageSize: ImagePageSize;
  };
  organize?: {
    pages: PdfWorkerOrganizePage[];
  };
  recipe?: {
    steps: RecipeStep[];
  };
  split?: PdfWorkerSplitOptions;
};

export type PdfWorkerRequest =
  | {
      id: string;
      files: PdfWorkerFile[];
      operation: PdfWorkerOperation;
      options?: PdfWorkerOptions;
      type: "prepare";
    }
  | {
      id: string;
      type: "cancel";
    };

export type PdfWorkerResponse =
  | {
      id: string;
      message: string;
      progress: number;
      type: "progress";
    }
  | {
      id: string;
      result: PdfWorkerResult;
      type: "complete";
    }
  | {
      id: string;
      reason: string;
      type: "cancelled";
    }
  | {
      code: PdfWorkerErrorCode;
      id: string;
      message: string;
      type: "error";
    };

export type PdfWorkerResult = {
  fileCount: number;
  filename?: string;
  integrityTrail?: RecipeIntegrityTrail;
  outputCheckReport?: OutputCheckReport;
  outputMimeType?: string;
  outputBytes?: ArrayBuffer;
  redactionCheck?: RedactionCheckResult;
  totalBytes: number;
  totalPages: number;
};

export type PdfWorkerErrorCode =
  | "worker_unavailable"
  | "resource_limit"
  | "invalid_pdf"
  | "password_protected_pdf"
  | "processing_failed"
  | "invalid_page_range"
  | "wrong_password"
  | "unsupported_encryption"
  | "cancelled";

export type PdfWorkerCapabilities = {
  type: "capabilities";
  rasterization: boolean;
};
