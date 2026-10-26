import packageInfo from "../../../package.json";

import { hashBytes } from "@/lib/integrity/hash-file";
import {
  auditPdfPrivacy,
  type PrivacyAuditReport,
} from "@/lib/pdf/privacy-audit";
import type { PrivacySanitizeOptions } from "@/lib/pdf/privacy-sanitize";
import {
  verifyTokensRemovedFromTextLayer,
  type RedactionCheckResult,
} from "@/lib/pdf/redaction-check";

export type OutputCheckStatus = "passed" | "failed" | "not_checked";

export type OutputCheck = {
  detail: string;
  id: string;
  label: string;
  required?: boolean;
  status: OutputCheckStatus;
};

export type OutputCheckReport = {
  checks: OutputCheck[];
  generatedAt: string;
  operations: string[];
  output: { pageCount: number | null; sha256: string | null };
  schema: "forge.output-check.v1";
  toolVersion: string;
};

type ReportOptions = {
  expectedPageCount: number;
  manualRegionCount?: number;
  ocrSuggestionCount?: number;
  operations: readonly string[];
  passwordProtected?: boolean;
  sanitize?: Partial<PrivacySanitizeOptions>;
  textCheck?: RedactionCheckResult | null;
  textTokens?: readonly string[];
  uninspectedImagePages?: number;
};

export async function createOutputCheckReport(
  bytes: ArrayBuffer,
  options: ReportOptions,
): Promise<OutputCheckReport> {
  const checks: OutputCheck[] = [];
  let sha256: string | null = null;

  try {
    sha256 = await hashBytes(bytes, "SHA-256");
  } catch {
    checks.push({
      detail: "The browser could not calculate the output hash.",
      id: "output-hash",
      label: "Output SHA-256",
      required: true,
      status: "not_checked",
    });
  }

  const report: OutputCheckReport = {
    checks,
    generatedAt: new Date().toISOString(),
    operations: [...options.operations],
    output: { pageCount: null, sha256 },
    schema: "forge.output-check.v1",
    toolVersion: packageInfo.version,
  };

  if (options.passwordProtected) {
    checks.push({
      detail:
        "The output is password protected. Reopen, text, and structure checks require unlocking it first.",
      id: "reopen",
      label: "Reopen output PDF",
      required: true,
      status: "not_checked",
    });
    addUnavailableChecks(checks, options);
    return report;
  }

  let audit: PrivacyAuditReport;

  try {
    audit = await auditPdfPrivacy(bytes);
  } catch {
    checks.push({
      detail:
        "The output could not be fully inspected by the local PDF parsers.",
      id: "reopen",
      label: "Reopen output PDF",
      status: "failed",
    });
    addUnavailableChecks(checks, options);
    return report;
  }

  report.output.pageCount = audit.pageCount;
  checks.push({
    detail: "The output was reopened and inspected locally.",
    id: "reopen",
    label: "Reopen output PDF",
    status: "passed",
  });
  checks.push({
    detail:
      audit.pageCount === options.expectedPageCount
        ? `${audit.pageCount} page${audit.pageCount === 1 ? "" : "s"} found as expected.`
        : `Expected ${options.expectedPageCount} pages; found ${audit.pageCount}.`,
    id: "page-count",
    label: "Page count",
    status: audit.pageCount === options.expectedPageCount ? "passed" : "failed",
  });

  await addTextCheck(checks, bytes, options);
  addImageChecks(checks, options);
  addStructureChecks(checks, audit, options.sanitize);
  return report;
}

export function outputCheckReportToJson(report: OutputCheckReport) {
  return `${JSON.stringify(report, null, 2)}\n`;
}

export function outputNeedsReview(report: OutputCheckReport) {
  return report.checks.some(
    (check) =>
      check.status === "failed" ||
      (check.required && check.status === "not_checked"),
  );
}

async function addTextCheck(
  checks: OutputCheck[],
  bytes: ArrayBuffer,
  options: ReportOptions,
) {
  const tokens = options.textTokens ?? [];

  if (tokens.length === 0) {
    checks.push({
      detail:
        "No accepted selectable-text values were supplied for an output text search.",
      id: "text-removal",
      label: "Accepted text removal",
      status: "not_checked",
    });
    return;
  }

  try {
    const result =
      options.textCheck ??
      (await verifyTokensRemovedFromTextLayer(bytes, tokens));
    checks.push({
      detail:
        result.status === "pass"
          ? `${result.checkedTokens} accepted value${result.checkedTokens === 1 ? "" : "s"} absent from the output text layer.`
          : `${result.remainingTokens.length} accepted value${result.remainingTokens.length === 1 ? "" : "s"} still found in the output text layer.`,
      id: "text-removal",
      label: "Accepted text removal",
      status: result.status === "pass" ? "passed" : "failed",
    });
  } catch {
    checks.push({
      detail: "The output text layer could not be searched.",
      id: "text-removal",
      label: "Accepted text removal",
      required: true,
      status: "not_checked",
    });
  }
}

function addImageChecks(checks: OutputCheck[], options: ReportOptions) {
  if (options.uninspectedImagePages) {
    checks.push({
      detail: `${options.uninspectedImagePages} page${options.uninspectedImagePages === 1 ? "" : "s"} without selectable text require visual review. OCR can miss sensitive image text.`,
      id: "image-pages",
      label: "Image-page PII coverage",
      required: true,
      status: "not_checked",
    });
  }

  if (options.ocrSuggestionCount) {
    checks.push({
      detail: `${options.ocrSuggestionCount} OCR-based region${options.ocrSuggestionCount === 1 ? "" : "s"} require visual review. OCR absence cannot prove image text was removed.`,
      id: "ocr-regions",
      label: "OCR redaction coverage",
      required: true,
      status: "not_checked",
    });
  }

  if (options.manualRegionCount) {
    checks.push({
      detail: `${options.manualRegionCount} manually drawn region${options.manualRegionCount === 1 ? "" : "s"} require visual review in the downloaded PDF.`,
      id: "manual-regions",
      label: "Manual redaction coverage",
      required: true,
      status: "not_checked",
    });
  }
}

function addStructureChecks(
  checks: OutputCheck[],
  audit: PrivacyAuditReport,
  sanitize?: Partial<PrivacySanitizeOptions>,
) {
  if (!sanitize || !Object.values(sanitize).some(Boolean)) {
    checks.push({
      detail: "This operation did not request PDF sanitization.",
      id: "hidden-structure",
      label: "Metadata and hidden structures",
      status: "not_checked",
    });
    return;
  }

  if (sanitize.stripMetadata) {
    const standard = audit.standardMetadata;
    const remaining = ["author", "title", "subject", "keywords"].filter((key) =>
      Boolean(standard[key]),
    );
    const problems = [
      ...(remaining.length > 0
        ? [`Standard fields remain: ${remaining.join(", ")}.`]
        : []),
      ...(audit.xmpPresent ? ["An XMP metadata packet remains."] : []),
    ];
    checks.push({
      detail:
        problems.length === 0
          ? "No author, title, subject, keywords, or XMP packet found. Other custom metadata was not checked."
          : problems.join(" "),
      id: "metadata",
      label: "Requested metadata removal",
      status: problems.length === 0 ? "passed" : "failed",
    });
  }

  if (sanitize.dropAttachments) {
    checks.push({
      detail:
        audit.attachments.length === 0
          ? "No attachment references found in supported PDF locations."
          : `${audit.attachments.length} attachment reference${audit.attachments.length === 1 ? "" : "s"} remain.`,
      id: "attachments",
      label: "Requested attachment removal",
      status: audit.attachments.length === 0 ? "passed" : "failed",
    });
  }

  if (sanitize.dropJavascript) {
    checks.push({
      detail:
        audit.javascript.length === 0
          ? "No JavaScript actions found in supported PDF locations."
          : `${audit.javascript.length} JavaScript action${audit.javascript.length === 1 ? "" : "s"} remain.`,
      id: "javascript",
      label: "Requested JavaScript removal",
      status: audit.javascript.length === 0 ? "passed" : "failed",
    });
  }

  if (sanitize.stripFormValues) {
    const formInspection = audit.inspection.checks.find(
      (check) => check.label === "Form fields",
    );
    const count = audit.formFields.filter((field) => field.value).length;
    checks.push({
      detail:
        formInspection?.status === "unknown"
          ? "Form field values could not be inspected."
          : count === 0
            ? "No populated AcroForm values found. Other form structures were not checked."
            : `${count} populated AcroForm value${count === 1 ? "" : "s"} remain.`,
      id: "form-values",
      label: "Requested form-value removal",
      required: true,
      status:
        formInspection?.status === "unknown"
          ? "not_checked"
          : count === 0
            ? "passed"
            : "failed",
    });
  }
}

function addUnavailableChecks(checks: OutputCheck[], options: ReportOptions) {
  checks.push({
    detail: "Page count was not checked on the final output.",
    id: "page-count",
    label: "Page count",
    required: true,
    status: "not_checked",
  });
  checks.push({
    detail: "The final output text layer was not searched.",
    id: "text-removal",
    label: "Accepted text removal",
    required: Boolean(options.textTokens?.length),
    status: "not_checked",
  });
  addImageChecks(checks, options);
  checks.push({
    detail:
      "Metadata, attachments, scripts, and form values were not inspected on the final output.",
    id: "hidden-structure",
    label: "Metadata and hidden structures",
    required: Boolean(
      options.sanitize && Object.values(options.sanitize).some(Boolean),
    ),
    status: "not_checked",
  });
}
