import type { PDFDocumentProxy } from "pdfjs-dist";
import { describe, expect, it, vi } from "vitest";

import {
  comparePdfDocuments,
  comparisonLimits,
  diffPageText,
} from "@/lib/pdf/compare-pdf";

function documentWith(pages: Array<{ text: string; width?: number }>) {
  const cleanup = vi.fn();
  return {
    document: {
      numPages: pages.length,
      getPage: vi.fn(async (number: number) => ({
        cleanup,
        getViewport: () => ({
          width: pages[number - 1].width ?? 320,
          height: 420,
        }),
        getTextContent: async () => ({
          items: [{ str: pages[number - 1].text, hasEOL: true }],
        }),
      })),
    } as unknown as PDFDocumentProxy,
    cleanup,
  };
}

describe("local PDF comparison", () => {
  it("reports word additions/removals while retaining matching words", () => {
    const diff = diffPageText(
      "Invoice total 100 due today",
      "Invoice total 200 due tomorrow",
    );
    expect(diff.limited).toBe(false);
    expect(
      diff.parts
        .filter((part) => part.kind === "same")
        .map((part) => part.text)
        .join(""),
    ).toContain("Invoice total");
    expect(
      diff.parts
        .filter((part) => part.kind === "removed")
        .map((part) => part.text)
        .join(""),
    ).toContain("100");
    expect(
      diff.parts
        .filter((part) => part.kind === "added")
        .map((part) => part.text)
        .join(""),
    ).toContain("200");
  });

  it("compares matching page numbers and does not call empty text unchanged", async () => {
    const left = documentWith([
      { text: "same words" },
      { text: "Old total" },
      { text: "" },
    ]);
    const right = documentWith([
      { text: "same    words", width: 400 },
      { text: "New total" },
      { text: "" },
      { text: "Additional page" },
    ]);
    const result = await comparePdfDocuments(left.document, right.document);
    expect(result.pages.map((page) => page.status)).toEqual([
      "text-unchanged",
      "text-changed",
      "not-checked",
      "added",
    ]);
    expect(result.pages[0].dimensionsChanged).toBe(true);
    expect(result.pages[3].diff).toEqual([
      { kind: "added", text: "Additional page" },
    ]);
    expect(left.cleanup).toHaveBeenCalledTimes(3);
    expect(right.cleanup).toHaveBeenCalledTimes(4);
  });

  it("identifies removed pages without treating graphics as text", async () => {
    const result = await comparePdfDocuments(
      documentWith([{ text: "A" }, { text: "" }]).document,
      documentWith([{ text: "" }]).document,
    );
    expect(result.pages.map((page) => page.status)).toEqual([
      "not-checked",
      "removed",
    ]);
  });

  it("bounds the diff matrix and shows complete text in coarse mode", () => {
    const left = "old ".repeat(800);
    const right = "new ".repeat(800);
    expect(diffPageText(left, right)).toEqual({
      limited: true,
      parts: [
        { kind: "removed", text: left },
        { kind: "added", text: right },
      ],
    });
  });

  it("cancels between pages without extracting the remaining document", async () => {
    const left = documentWith([{ text: "A" }, { text: "B" }]);
    const right = documentWith([{ text: "C" }, { text: "D" }]);
    const controller = new AbortController();
    await expect(
      comparePdfDocuments(left.document, right.document, {
        signal: controller.signal,
        onProgress: () => controller.abort(),
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(left.document.getPage).toHaveBeenCalledTimes(1);
    expect(right.document.getPage).toHaveBeenCalledTimes(1);
  });

  it("rejects excessive page or extracted text counts", async () => {
    const huge = {
      numPages: comparisonLimits.maxPages + 1,
    } as PDFDocumentProxy;
    await expect(
      comparePdfDocuments(huge, documentWith([]).document),
    ).rejects.toThrow("200 pages");
    await expect(
      comparePdfDocuments(
        documentWith([{ text: "a".repeat(comparisonLimits.maxCharacters + 1) }])
          .document,
        documentWith([{ text: "a" }]).document,
      ),
    ).rejects.toThrow("too much text");
  });
});
