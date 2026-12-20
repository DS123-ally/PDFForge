import { describe, expect, it } from "vitest";

import { getTool } from "@/config/tools";
import {
  suggestTools,
  type SmartFileFacts,
} from "@/lib/tools/smart-tool-suggestions";

function fact(
  name: string,
  extra: Partial<SmartFileFacts> = {},
): SmartFileFacts {
  return { file: { name, type: "", size: 1024 }, ...extra };
}

const slugs = (files: SmartFileFacts[]) =>
  suggestTools(files).suggestions.map(({ slug }) => slug);

describe("smart tool suggestions", () => {
  it("suggests merging or making a document packet from PDFs", () => {
    expect(slugs([fact("first.pdf"), fact("second.pdf")])).toEqual([
      "merge-pdf",
      "document-packet",
    ]);
  });

  it("prioritizes compression for a large PDF and offers page tools", () => {
    const suggestions = slugs([
      fact("large.pdf", {
        file: {
          name: "large.pdf",
          type: "application/pdf",
          size: 8 * 1024 * 1024,
        },
        pageCount: 20,
        imageCount: 10,
      }),
    ]);
    expect(suggestions[0]).toBe("compress-pdf");
    expect(suggestions).toContain("split-pdf");
    expect(suggestions).toContain("extract-text");
  });

  it("does not recommend splitting a known single-page PDF", () => {
    const suggestions = slugs([fact("single.pdf", { pageCount: 1 })]);
    expect(suggestions).not.toContain("split-pdf");
    expect(suggestions).toContain("privacy-inspector");
  });

  it("directs protected PDFs to the known-password unlock tool", () => {
    expect(slugs([fact("locked.pdf", { isPasswordProtected: true })])).toEqual([
      "unlock-pdf",
    ]);
    expect(
      slugs([
        fact("locked.pdf", { isPasswordProtected: true }),
        fact("other.pdf"),
      ]),
    ).toEqual([]);
  });

  it("combines compatible photos and never silently drops mixed inputs", () => {
    expect(slugs([fact("front.jpg"), fact("back.png")])).toEqual([
      "images-to-pdf",
    ]);
    const mixed = suggestTools([fact("front.jpg"), fact("other.pdf")]);
    expect(mixed.suggestions).toEqual([]);
    expect(mixed.message).toMatch(/one type at a time/);
  });

  it.each([
    ["file.docx", "word-to-pdf"],
    ["file.xlsx", "excel-to-pdf"],
    ["file.pptx", "powerpoint-to-pdf"],
    ["file.md", "markdown-to-pdf"],
    ["file.csv", "csv-to-pdf"],
  ])("routes %s to %s", (name, slug) => {
    expect(slugs([fact(name)])).toEqual([slug]);
    expect(getTool(slug)).toBeDefined();
    expect(slugs([fact(name), fact(name)])).toEqual([]);
  });
});
