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

async function compareLines(left: string[], right: string[]) {
  return (
    await comparePdfDocuments(
      documentWith(left.map((text) => ({ text }))).document,
      documentWith(right.map((text) => ({ text }))).document,
    )
  ).pages;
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

  it("keeps word and dimension changes separate and does not call empty text unchanged", async () => {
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

  it.each([0, 1, 3])(
    "keeps every later page aligned after an insertion or deletion at offset %i",
    async (at) => {
      const original = ["Introduction", "Payment schedule", "Appendix"];
      const revised = original.toSpliced(
        at,
        0,
        "New notice",
        "Second enclosure",
      );
      for (const reversed of [false, true]) {
        const pairs = reversed
          ? await compareLines(revised, original)
          : await compareLines(original, revised);
        expect(
          pairs.map((p) => [p.leftPageNumber, p.rightPageNumber, p.status]),
        ).toEqual(
          revised.map((_, i) => {
            const extra = i >= at && i < at + 2;
            const shorter = extra ? null : i < at ? i + 1 : i - 1;
            return [
              reversed ? i + 1 : shorter,
              reversed ? shorter : i + 1,
              extra ? (reversed ? "removed" : "added") : "text-unchanged",
            ];
          }),
        );
      }
    },
  );

  it("lines up a lightly edited page and renumbered footers across a new cover and a deletion", async () => {
    const pairs = await compareLines(
      [
        "Delivery dates for the April shipment. Page 1",
        "Payment under this contract is due within 30 days. Page 2",
        "Superseded attachment",
        "Signature sheet",
      ],
      [
        "Cover letter",
        "Delivery dates for the April shipment. Page 2",
        "Payment under this contract is due within 45 days. Page 3",
        "Signature sheet",
      ],
    );
    expect(
      pairs.map((p) => [p.leftPageNumber, p.rightPageNumber, p.status]),
    ).toEqual([
      [null, 1, "added"],
      [1, 2, "text-changed"],
      [2, 3, "text-changed"],
      [3, null, "removed"],
      [4, 4, "text-unchanged"],
    ]);
    expect(pairs[2].diff).toEqual(
      expect.arrayContaining([
        { kind: "removed", text: "30 " },
        { kind: "added", text: "45 " },
      ]),
    );
  });

  it("pairs short pages by their content when printed page numbers are reassigned", async () => {
    const pairs = await compareLines(
      ["Shipping Page 1", "Billing Page 2", "Warranty Page 3"],
      ["Notice Page 1", "Shipping Page 2", "Billing Page 3", "Warranty Page 4"],
    );
    expect(
      pairs.map((p) => [p.leftPageNumber, p.rightPageNumber, p.status]),
    ).toEqual([
      [null, 1, "added"],
      [1, 2, "text-changed"],
      [2, 3, "text-changed"],
      [3, 4, "text-changed"],
    ]);
    expect(pairs[1].diff).toContainEqual({ kind: "added", text: "2" });
    expect(pairs.slice(1).map((p) => p.matchedBy)).toEqual([
      "body-text",
      "body-text",
      "body-text",
    ]);
  });

  it("uses each repeated or textless page once, keeping ambiguous pairs in order", async () => {
    const pairs = await compareLines(
      ["Terms", "", "", "Terms", "Closing"],
      ["Cover", "Terms", "", "", "", "Terms", "Closing"],
    );
    expect(
      pairs.map((p) => [p.leftPageNumber, p.rightPageNumber, p.status]),
    ).toEqual([
      [null, 1, "added"],
      [1, 2, "text-unchanged"],
      [2, 3, "not-checked"],
      [3, 4, "not-checked"],
      [null, 5, "added"],
      [4, 6, "text-unchanged"],
      [5, 7, "text-unchanged"],
    ]);
    expect(pairs[2]).toMatchObject({ matchedBy: "order", diff: [] });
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
    expect(result.pages[0].diff).toEqual([]);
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

  it("can cancel while comparing aligned rows without returning a partial result", async () => {
    const controller = new AbortController();
    const compared: number[] = [];
    await expect(
      comparePdfDocuments(
        documentWith([{ text: "One" }, { text: "Two" }]).document,
        documentWith([{ text: "Zero" }, { text: "One" }, { text: "Two" }])
          .document,
        {
          signal: controller.signal,
          onProgress: (done, total, phase) => {
            if (phase === "comparing") {
              expect(total).toBe(3);
              compared.push(done);
              controller.abort();
            }
          },
        },
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(compared).toEqual([1]);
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
