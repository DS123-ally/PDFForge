import { bundledWordFamilies } from "@/lib/convert/docx-font-names";

export function docxFidelityWarnings(
  xmlParts: readonly string[],
  fontNames: readonly string[],
) {
  const warnings: string[] = [];
  const documentXml = xmlParts.join("\n");
  const unbundledFonts = fontNames.filter(
    (name) => !bundledWordFamilies.includes(name),
  );

  if (unbundledFonts.length > 0) {
    const examples = unbundledFonts.slice(0, 3).join(", ");
    warnings.push(
      `Some Word fonts are not bundled (${examples}${unbundledFonts.length > 3 ? ", and others" : ""}). A substitute may change line spacing or page breaks.`,
    );
  }

  if (
    /<(?:wpg|wps):|<v:(?:shape|group|rect|oval|textbox)\b/i.test(documentXml)
  ) {
    warnings.push(
      "This file contains grouped or legacy Word drawings. Check their position and appearance in the PDF preview.",
    );
  }

  const fieldInstructions = [
    ...documentXml.matchAll(/<w:instrText\b[^>]*>([\s\S]*?)<\/w:instrText>/gi),
    ...documentXml.matchAll(/<w:fldSimple\b[^>]*w:instr="([^"]*)"/gi),
  ];

  if (
    fieldInstructions.some((match) =>
      /\b(?:PAGE|NUMPAGES|PAGEREF|REF|TOC)\b/i.test(match[1] ?? ""),
    )
  ) {
    warnings.push(
      "Word fields such as page numbers or references may not recalculate in the browser. Check them in the PDF preview.",
    );
  }

  if (/<w:altChunk\b/i.test(documentXml)) {
    warnings.push(
      "This file includes imported HTML content. Check that it appears correctly in the PDF preview.",
    );
  }

  return warnings;
}
