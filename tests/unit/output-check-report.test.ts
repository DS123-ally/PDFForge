import { describe, expect, it } from "vitest";

import {
  createOutputCheckReport,
  outputNeedsReview,
  outputCheckReportToJson,
} from "@/lib/pdf/output-check-report";
import {
  createEncryptedPdfBytes,
  createTextPdfBytes,
  toArrayBuffer,
} from "../fixtures/pdf";

describe("local output check report", () => {
  it("reports failed final-output checks without exporting sensitive text", async () => {
    const bytes = toArrayBuffer(await createTextPdfBytes("SECRET-CUSTOMER"));
    const report = await createOutputCheckReport(bytes, {
      expectedPageCount: 2,
      operations: ["redact-pdf", "sanitize-pdf"],
      sanitize: { stripMetadata: true },
      textCheck: {
        checkedTokens: 1,
        remainingTokens: ["SECRET-CUSTOMER"],
        status: "fail",
      },
      textTokens: ["SECRET-CUSTOMER"],
    });

    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "reopen", status: "passed" }),
        expect.objectContaining({ id: "page-count", status: "failed" }),
        expect.objectContaining({ id: "text-removal", status: "failed" }),
        expect.objectContaining({ id: "metadata", status: "failed" }),
      ]),
    );
    expect(report.output.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(
      report.checks.find((check) => check.id === "metadata")?.detail,
    ).toContain("title");
    expect(outputNeedsReview(report)).toBe(true);
    expect(outputCheckReportToJson(report)).not.toContain("SECRET-CUSTOMER");
    expect(outputCheckReportToJson(report)).not.toContain("Sample title");
  });

  it("marks protected outputs as uninspected", async () => {
    const bytes = toArrayBuffer(await createEncryptedPdfBytes());
    const report = await createOutputCheckReport(bytes, {
      expectedPageCount: 1,
      operations: ["password-protect-pdf"],
      passwordProtected: true,
    });

    expect(report.checks).toContainEqual(
      expect.objectContaining({ id: "reopen", status: "not_checked" }),
    );
    expect(report.checks.some((check) => check.status === "passed")).toBe(
      false,
    );
    expect(outputNeedsReview(report)).toBe(true);
  });
});
