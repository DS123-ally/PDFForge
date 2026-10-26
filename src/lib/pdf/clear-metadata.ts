import { PDFDict, PDFName, PDFRef, PDFStream, type PDFDocument } from "pdf-lib";

export function clearPdfMetadata(pdf: PDFDocument) {
  pdf.setTitle("");
  pdf.setAuthor("");
  pdf.setSubject("");
  pdf.setKeywords([]);
  pdf.setProducer("PDFForge");
  pdf.setCreator("PDFForge");
  pdf.setCreationDate(new Date(0));
  pdf.setModificationDate(new Date(0));

  const metadataKey = PDFName.of("Metadata");
  const metadataRefs = new Map<string, PDFRef>();

  function removeMetadataEntry(dict: PDFDict) {
    const value = dict.get(metadataKey);
    if (value instanceof PDFRef) metadataRefs.set(value.toString(), value);
    dict.delete(metadataKey);
  }

  removeMetadataEntry(pdf.catalog);

  for (const [ref, object] of pdf.context.enumerateIndirectObjects()) {
    if (object instanceof PDFDict) removeMetadataEntry(object);
    if (object instanceof PDFStream) {
      removeMetadataEntry(object.dict);
      if (object.dict.lookup(PDFName.of("Type"))?.toString() === "/Metadata") {
        metadataRefs.set(ref.toString(), ref);
      }
    }
  }

  // Removing a dictionary entry alone leaves the old stream in pdf-lib's
  // context, and save() would still serialize its bytes into the output.
  for (const ref of metadataRefs.values()) pdf.context.delete(ref);
}
