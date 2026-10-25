import { describe, expect, it } from "vitest";

import { docxFidelityWarnings } from "@/lib/convert/docx-fidelity";

describe("Word conversion fidelity warnings", () => {
  it("identifies drawings, fields, imported content, and substituted fonts", () => {
    const warnings = docxFidelityWarnings(
      [
        '<w:document><wps:wsp/><w:instrText> PAGE </w:instrText><w:altChunk r:id="rId1"/></w:document>',
      ],
      ["Calibri", "Custom College Font"],
    );

    expect(warnings.join(" ")).toContain("Custom College Font");
    expect(warnings.join(" ")).toContain("drawings");
    expect(warnings.join(" ")).toContain("page numbers");
    expect(warnings.join(" ")).toContain("imported HTML");
  });

  it("does not warn for an ordinary document with bundled fonts", () => {
    expect(
      docxFidelityWarnings(
        ["<w:document><w:t>Hello</w:t></w:document>"],
        ["Calibri"],
      ),
    ).toEqual([]);
  });
});
