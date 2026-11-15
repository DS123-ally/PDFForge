import type { PDFDocument } from "pdf-lib";
import { assertOutputBudget } from "@/lib/performance/resource-limits";

export async function savePdf(
  document: PDFDocument,
  updateFieldAppearances = true,
) {
  const bytes = await document.save({
    addDefaultPage: false,
    useObjectStreams: true,
    updateFieldAppearances,
  });
  assertOutputBudget(bytes.byteLength);
  return bytes;
}
