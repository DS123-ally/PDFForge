import { describe, expect, it } from "vitest";

import { selectPdfContext, splitExtractedPages } from "@/lib/ai/pdf-context";

describe("Chat with PDF excerpts", () => {
  it("keeps page numbers and skips pages without selectable text", () => {
    expect(
      splitExtractedPages(
        "report.pdf",
        "Page 1\nRevenue grew.\n\nPage 2\n\nPage 3\nCosts fell.",
      ),
    ).toEqual([
      { fileName: "report.pdf", pageNumber: 1, text: "Revenue grew." },
      { fileName: "report.pdf", pageNumber: 3, text: "Costs fell." },
    ]);
  });

  it("prioritizes relevant pages and bounds the text sent to Gemini", () => {
    const pages = [
      { fileName: "a.pdf", pageNumber: 1, text: "Introduction ".repeat(1_000) },
      { fileName: "b.pdf", pageNumber: 5, text: "The annual revenue was 42." },
    ];
    const context = selectPdfContext(pages, "What was the annual revenue?");
    expect(context.startsWith("[b.pdf, page 5]")).toBe(true);
    expect(context).toContain("[a.pdf, page 1]");
    expect(context.length).toBeLessThan(41_000);
  });

  it("includes a page from each PDF when one file has many matches", () => {
    const pages = [
      ...Array.from({ length: 30 }, (_, index) => ({
        fileName: "first.pdf",
        pageNumber: index + 1,
        text: "revenue revenue revenue",
      })),
      { fileName: "second.pdf", pageNumber: 1, text: "Other details" },
    ];
    expect(selectPdfContext(pages, "revenue")).toContain(
      "[second.pdf, page 1]",
    );
  });

  it("keeps a match near the end of a long page", () => {
    const context = selectPdfContext(
      [
        {
          fileName: "long.pdf",
          pageNumber: 1,
          text: `${"filler ".repeat(1_000)}The final total is 99.`,
        },
      ],
      "final total",
    );
    expect(context).toContain("The final total is 99.");
  });
});
