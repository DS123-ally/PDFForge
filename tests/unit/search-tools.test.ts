import { describe, expect, it } from "vitest";

import { getTool, toolsInDisplayOrder } from "@/config/tools";
import { searchTools, toolSearchAliases } from "@/lib/tools/search-tools";

describe("tool search", () => {
  it.each([
    ["join PDFs", "merge-pdf"],
    ["  JOIN   PDFs  ", "merge-pdf"],
    ["reduce size", "compress-pdf"],
    ["JPG to PDF", "images-to-pdf"],
    ["PDF to JPG", "pdf-to-images"],
    ["Word to PDF", "word-to-pdf"],
    ["PDF-to-Word", "pdf-to-word"],
    ["pdf translator", "translate-pdf"],
    ["pptx to pdf", "powerpoint-to-pdf"],
    ["pdf-to-ppt", "pdf-to-ppt"],
    ["lock pdf", "password-protect-pdf"],
    ["remove password", "unlock-pdf"],
    ["sign pdf", "annotate-pdf"],
    ["recipe", "private-recipes"],
    ["réduce size", "compress-pdf"],
  ])(
    "finds %s without including reverse or incidental matches",
    (query, slug) => {
      expect(searchTools(query).map((tool) => tool.slug)).toEqual([slug]);
    },
  );

  it("supports multiple words in a different order", () => {
    expect(searchTools("pdf merge").map((tool) => tool.slug)).toContain(
      "merge-pdf",
    );
  });

  it("preserves the main-first order and does not mutate the registry", () => {
    const result = searchTools("   ");
    expect(result).toEqual(toolsInDisplayOrder);
    expect(result).not.toBe(toolsInDisplayOrder);
    expect(searchTools("pdf").map((tool) => tool.slug)).toEqual(
      toolsInDisplayOrder
        .filter((tool) => searchTools("pdf").includes(tool))
        .map((tool) => tool.slug),
    );
  });

  it("only returns provided candidates and has no fallback for unknown tasks", () => {
    expect(searchTools("join pdf", [getTool("compress-pdf")!])).toEqual([]);
    expect(searchTools("no-such-tool-12345")).toEqual([]);
    expect(
      searchTools("Security").some((tool) => tool.category === "Security"),
    ).toBe(true);
  });

  it("keeps every alias connected to a registered tool", () => {
    for (const slug of Object.keys(toolSearchAliases)) {
      expect(getTool(slug), slug).toBeDefined();
    }
  });
});
