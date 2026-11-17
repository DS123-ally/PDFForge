import { describe, expect, it } from "vitest";

import { availablePdfName, parsePdfCitations } from "@/lib/ai/pdf-citations";

const documents = [
  {
    id: "one",
    name: "Budget [final], Q1 (2).pdf",
    pages: [{ pageNumber: 1 }, { pageNumber: 3 }],
  },
  { id: "two", name: "résumé.pdf", pages: [{ pageNumber: 2 }] },
];

describe("PDF answer citations", () => {
  it("links exact source names, including punctuation and Unicode, to their real page numbers", () => {
    const parts = parsePdfCitations(
      "See [Budget [final], Q1 (2).pdf, page 3] and [résumé.pdf, Page 2].",
      documents,
    );
    expect(parts.filter((part) => part.type === "citation")).toEqual([
      {
        type: "citation",
        text: "[Budget [final], Q1 (2).pdf, page 3]",
        documentId: "one",
        pageNumber: 3,
      },
      {
        type: "citation",
        text: "[résumé.pdf, Page 2]",
        documentId: "two",
        pageNumber: 2,
      },
    ]);
    expect(parts.map(({ text }) => text).join("")).toBe(
      "See [Budget [final], Q1 (2).pdf, page 3] and [résumé.pdf, Page 2].",
    );
  });

  it("leaves invented files, unknown pages and unfinished streamed references as plain text", () => {
    const text =
      "[other.pdf, page 1] [résumé.pdf, page 0] [résumé.pdf, page 99999999999999999999] [Budget [final], Q1 (2).pdf, page 2] [résumé.pdf, page";
    const parts = parsePdfCitations(text, documents);
    expect(parts).toEqual([{ type: "text", text }]);
  });

  it("does not treat regex characters in a filename as a pattern", () => {
    const text = "[Budget xfinalx, Q1 2.pdf, page 3]";
    expect(parsePdfCitations(text, documents)).toEqual([
      { type: "text", text },
    ]);
  });

  it("gives duplicate uploads distinct labels without colliding with existing numbered names", () => {
    expect(
      availablePdfName("report.pdf", new Set(["report.pdf", "report (2).pdf"])),
    ).toBe("report (3).pdf");
    expect(availablePdfName("Annual.PDF", new Set(["Annual.PDF"]))).toBe(
      "Annual (2).PDF",
    );
  });
});
