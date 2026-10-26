import { describe, expect, it, vi } from "vitest";

import {
  createOutputCheckReport,
  outputCheckReportToJson,
  outputNeedsReview,
} from "@/lib/pdf/output-check-report";
import { checkRenderedOutput } from "@/lib/pdf/output-render-check";
import { createTextPdfBytes, toArrayBuffer } from "../fixtures/pdf";

vi.mock("@/lib/pdf/output-render-check", () => ({
  checkRenderedOutput: vi.fn(),
}));

describe("rendered output report", () => {
  it("flags accepted text found by rendered-page OCR without exporting it", async () => {
    vi.mocked(checkRenderedOutput).mockResolvedValue({
      ocrCheckedPages: 1,
      ocrError: false,
      pageCount: 1,
      remainingTokenCount: 1,
      renderedPages: 1,
      renderError: false,
    });
    const bytes = toArrayBuffer(await createTextPdfBytes("Public text"));
    const report = await createOutputCheckReport(bytes, {
      expectedPageCount: 1,
      operations: ["redact-pdf"],
      textCheck: { checkedTokens: 1, remainingTokens: [], status: "pass" },
      textTokens: ["SECRET-CUSTOMER"],
    });

    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "page-render", status: "passed" }),
        expect.objectContaining({
          id: "rendered-text-removal",
          status: "failed",
        }),
      ]),
    );
    expect(outputNeedsReview(report)).toBe(true);
    expect(outputCheckReportToJson(report)).not.toContain("SECRET-CUSTOMER");
  });

  it("requires review when rendered pages or OCR cannot be checked", async () => {
    vi.mocked(checkRenderedOutput).mockResolvedValue({
      ocrCheckedPages: 0,
      ocrError: true,
      pageCount: 1,
      remainingTokenCount: 0,
      renderedPages: 0,
      renderError: true,
    });
    const bytes = toArrayBuffer(await createTextPdfBytes("Public text"));
    const report = await createOutputCheckReport(bytes, {
      expectedPageCount: 1,
      operations: ["redact-pdf"],
      textTokens: ["SECRET-CUSTOMER"],
    });

    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "page-render", status: "failed" }),
        expect.objectContaining({
          id: "rendered-text-removal",
          status: "not_checked",
        }),
      ]),
    );
    expect(outputNeedsReview(report)).toBe(true);
  });
});
