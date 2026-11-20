import type { PDFDocumentProxy } from "pdfjs-dist";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  comparePdfDocuments,
  comparisonLimits,
  correctComparisonMatch,
  resetComparisonMatches,
  diffPageText,
} from "@/lib/pdf/compare-pdf";
import {
  describeScan,
  readComparisonThumbnail,
} from "@/lib/pdf/comparison-thumbnail";

vi.mock(import("@/lib/pdf/comparison-thumbnail"), async (original) => ({
  ...(await original()),
  readComparisonThumbnail: vi.fn(),
}));
beforeEach(() => {
  vi.mocked(readComparisonThumbnail).mockReset().mockResolvedValue(null);
});

function scan(mark: number | null, paper = 255) {
  const width = 64,
    height = 64;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ink =
        mark !== null &&
        x >= 4 + mark * 12 &&
        x < 13 + mark * 12 &&
        y > 8 &&
        y < 52;
      const offset = 4 * (y * width + x);
      data.fill(ink ? 45 : paper, offset, offset + 3);
    }
  }
  return describeScan({ width, height, data });
}

function pageNumbers(result: Awaited<ReturnType<typeof comparePdfDocuments>>) {
  return result.pages.map(({ leftPageNumber, rightPageNumber }) => [
    leftPageNumber,
    rightPageNumber,
  ]);
}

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
  it("matches image-only pages past an inserted cover even with different exposure", async () => {
    const left = documentWith([{ text: "" }, { text: "" }]).document;
    const right = documentWith([
      { text: "" },
      { text: "" },
      { text: "" },
    ]).document;
    const original = [scan(0), scan(1)];
    const revised = [scan(2), scan(0, 225), scan(1, 235)];
    vi.mocked(readComparisonThumbnail).mockImplementation(
      async (pdf, n) => (pdf === left ? original : revised)[n - 1],
    );
    const result = await comparePdfDocuments(left, right);
    expect(pageNumbers(result)).toEqual([
      [null, 1],
      [1, 2],
      [2, 3],
    ]);
    expect(result.pages.map((p) => [p.matchedBy, p.status])).toEqual([
      [null, "added"],
      ["thumbnail", "not-checked"],
      ["thumbnail", "not-checked"],
    ]);
    expect(readComparisonThumbnail).toHaveBeenCalledTimes(5);
    const reversed = await comparePdfDocuments(right, left);
    expect(pageNumbers(reversed)).toEqual([
      [1, null],
      [2, 1],
      [3, 2],
    ]);
  });

  it("uses manual matches to disambiguate repeated scans, including unpair and reset", async () => {
    const left = documentWith([
      { text: "" },
      { text: "" },
      { text: "Closing" },
    ]).document;
    const right = documentWith([
      { text: "" },
      { text: "" },
      { text: "" },
      { text: "Closing" },
    ]).document;
    vi.mocked(readComparisonThumbnail).mockResolvedValue(scan(1));
    const automatic = await comparePdfDocuments(left, right);
    expect(automatic.pages[0].matchedBy).toBe("possible-thumbnail");
    expect(readComparisonThumbnail).toHaveBeenCalledTimes(5);
    const fixed = correctComparisonMatch(automatic, automatic.pages[0], 2);
    expect(pageNumbers(fixed)).toEqual([
      [null, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ]);
    expect(fixed.pages[1].matchedBy).toBe("manual");
    expect(() => correctComparisonMatch(fixed, fixed.pages[2], 1)).toThrow(
      /surrounding/,
    );
    expect(() => correctComparisonMatch(fixed, fixed.pages[2], 4)).toThrow(
      /surrounding/,
    );
    const unpaired = correctComparisonMatch(fixed, fixed.pages[2], null);
    expect(unpaired.pages).toContainEqual(
      expect.objectContaining({
        leftPageNumber: 2,
        rightPageNumber: null,
        matchedBy: "manual",
        status: "removed",
      }),
    );
    expect(unpaired.pages).toContainEqual(
      expect.objectContaining({
        leftPageNumber: null,
        rightPageNumber: 3,
        status: "added",
      }),
    );
    expect(
      unpaired.pages.find((p) => p.leftPageNumber === 1)?.rightPageNumber,
    ).toBe(2);
    expect(resetComparisonMatches(unpaired).pages).toEqual(automatic.pages);
    const added = automatic.pages.find((p) => p.status === "added")!;
    const fromRevised = correctComparisonMatch(automatic, added, 2);
    expect(
      fromRevised.pages.find(
        (p) => p.rightPageNumber === added.rightPageNumber,
      ),
    ).toMatchObject({
      leftPageNumber: 2,
      matchedBy: "manual",
    });
    expect(readComparisonThumbnail).toHaveBeenCalledTimes(5);
  });

  it("keeps numeric content distinct from a printed page number", async () => {
    const pages = await compareLines(
      ["100720", "100721"],
      ["Cover", "100720", "100721"],
    );
    expect(
      pages.map((p) => [p.leftPageNumber, p.rightPageNumber, p.matchedBy]),
    ).toEqual([
      [null, 1, null],
      [1, 2, "text"],
      [2, 3, "text"],
    ]);
    expect(readComparisonThumbnail).not.toHaveBeenCalled();
  });

  it("preserves text anchors while matching a scan to an OCR page and ignores stamped page numbers", async () => {
    const left = documentWith([
      { text: "Introduction" },
      { text: "Page 2" },
      { text: "Closing" },
    ]).document;
    const right = documentWith([
      { text: "Introduction" },
      { text: "Page 2" },
      { text: "A searchable copy of the scan" },
      { text: "Closing" },
    ]).document;
    vi.mocked(readComparisonThumbnail).mockImplementation(async (pdf, n) =>
      scan(pdf === right && n === 2 ? 2 : 0),
    );
    const result = await comparePdfDocuments(left, right);
    expect(pageNumbers(result)).toEqual([
      [1, 1],
      [null, 2],
      [2, 3],
      [3, 4],
    ]);
    expect(result.pages[2].matchedBy).toBe("thumbnail");
    expect(readComparisonThumbnail).toHaveBeenCalledTimes(3);
  });

  it("leaves blank pages uncertain and can cancel during thumbnail collection", async () => {
    expect(scan(null)).toBeNull();
    const controller = new AbortController();
    const pdf = documentWith([{ text: "" }, { text: "" }]).document;
    await expect(
      comparePdfDocuments(pdf, pdf, {
        signal: controller.signal,
        onProgress: (n, _, phase) => {
          if (n === 1 && phase === "thumbnails") controller.abort();
        },
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(readComparisonThumbnail).toHaveBeenCalledTimes(1);
  });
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
