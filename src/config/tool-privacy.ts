export type ToolPrivacy = {
  reads: string;
  slug: string;
  writes: string;
};

export const toolPrivacy: readonly ToolPrivacy[] = [
  {
    slug: "verify-pdf-signature",
    reads: "The PDF bytes, signature fields and embedded certificates.",
    writes:
      "A local verification review and optional JSON report containing certificate and signature details.",
  },
  {
    slug: "translate-pdf",
    reads:
      "One PDF, its visible pages and selectable text, and your chosen languages. The browser may download an on-device translation model.",
    writes:
      "A flattened translated PDF with approximate layout. No document text is sent to a cloud translation service.",
  },
  {
    slug: "id-card-sheet",
    reads:
      "One or two card images and the size, rotation, spacing, and layout you choose.",
    writes:
      "A one-page A4 PDF containing the visible images and optional side labels. Images are decoded locally and may be resized to the device's canvas limits. Source image metadata is not copied.",
  },
  {
    slug: "fill-pdf-forms",
    reads: "One PDF, its existing form fields, and the values you enter.",
    writes:
      "A local PDF copy with filled, editable fields or visible additions on flat forms. XFA data stays in the PDF. Password fields are masked but their values are stored, not encrypted. Saving edits may invalidate existing digital signatures.",
  },
  {
    slug: "document-packet",
    reads:
      "The PDFs in your chosen order, cover text, section titles, and Bates settings.",
    writes:
      "One PDF packet with generated cover and contents pages, section bookmarks, and Bates labels. Filled form fields become static page content.",
  },
  {
    slug: "pdf-accessibility-checker",
    reads:
      "Document metadata, structure tags, selectable text and local page previews.",
    writes:
      "An on-screen review and optional JSON findings without source filenames or text excerpts.",
  },
  {
    slug: "print-readiness",
    reads:
      "Page dimensions, rotations, and image placements in the PDF you choose.",
    writes: "An on-screen review and page previews in this tab.",
  },
  {
    slug: "bookmark-editor",
    reads: "One PDF, its bookmarks, and the titles and pages you choose.",
    writes: "A local PDF copy with the edited bookmark outline.",
  },
  {
    slug: "compare-pdf",
    reads:
      "Two PDFs, their rendered pages, and selectable text. Comparison results stay in this tab.",
    writes:
      "An on-screen comparison with page and text changes. It does not modify the source PDFs or automatically compare scanned text, images, or hidden objects.",
  },
  {
    slug: "annotate-pdf",
    reads:
      "One PDF, text and placement settings you enter, and optional PNG/JPEG images or drawn, typed, or uploaded signatures.",
    writes:
      "A PDF with visible overlays added to page content. Existing content remains underneath. Overlays do not redact information or create certificate-based digital signatures. Existing digital signatures may be invalidated.",
  },
  {
    slug: "merge-pdf",
    reads: "The PDF files you drop, in the order shown.",
    writes: "One combined PDF.",
  },
  {
    slug: "compress-pdf",
    reads:
      "The PDF you drop. Page-picture mode also reads the pixels of each rendered page.",
    writes:
      "A PDF. Lossless rewrite keeps selectable text and returns the original file when the rewrite is not smaller. Page pictures are JPEG pages without selectable text.",
  },
  {
    slug: "repair-pdf",
    reads:
      "The PDF you drop. Recover pictures also reads the pixels of each page it can draw.",
    writes:
      "A new PDF. Rebuild copies pages it can read and keeps selectable text when that content survives. Recover pictures are JPEG pages without selectable text. Signatures are not kept.",
  },
  {
    slug: "private-recipes",
    reads:
      "The PDFs you drop, the steps in the recipe, and any password you type for a protect step. An optional settings save stores the recipe only.",
    writes:
      "One PDF from the recipe, plus the before and after hashes shown on the page.",
  },
  {
    slug: "split-pdf",
    reads: "One PDF and the pages or ranges you enter.",
    writes: "One PDF, or a ZIP when the mode produces more than one file.",
  },
  {
    slug: "organize-pdf",
    reads:
      "One PDF, its page previews, and the order, rotation, and page removals you choose. Blank-page checks render small page previews locally.",
    writes: "One reorganized PDF.",
  },
  {
    slug: "scan-document",
    reads:
      "Camera frames or photos you pick. Optional English OCR reads the flattened page on this device.",
    writes: "A PDF. OCR text, when you leave it on, is inside that file.",
  },
  {
    slug: "images-to-pdf",
    reads:
      "JPG or PNG files and the page size, orientation, margins, and fit you set.",
    writes: "One PDF.",
  },
  {
    slug: "pdf-to-images",
    reads: "One PDF and the pages, format, and resolution you choose.",
    writes: "JPG or PNG files.",
  },
  {
    slug: "pdf-to-word",
    reads:
      "The PDF text layer. Pages with no selectable text can be read with on-device English OCR when that option is on. Page pictures are included only when that option is on.",
    writes: "A .docx file.",
  },
  {
    slug: "pdf-to-excel",
    reads:
      "Selectable PDF text, including gaps that become columns. Pages with no selectable text can be read with on-device English OCR when that option is on.",
    writes: "A .xlsx file.",
  },
  {
    slug: "pdf-to-ppt",
    reads:
      "Page pictures when that option is on. Otherwise the slide text comes from the text layer, with on-device English OCR on empty pages when that option is on.",
    writes: "A .pptx file.",
  },
  {
    slug: "pdf-to-html",
    reads:
      "Headings, paragraphs, and simple tables from the text layer, plus page pictures when that option is on. Empty pages can use on-device English OCR when that option is on.",
    writes: "An HTML file.",
  },
  {
    slug: "word-to-pdf",
    reads:
      "The .docx and any optional fonts you select, including document text, pictures, headers, footers and page setup.",
    writes: "A local PDF of the document’s printable pages.",
  },
  {
    slug: "excel-to-pdf",
    reads:
      "Workbook cells, styles, formulas, pictures, charts and print settings in the .xlsx, plus any fonts you select.",
    writes:
      "A local PDF of printed sheets, or plain tables in lightweight mode.",
  },
  {
    slug: "powerpoint-to-pdf",
    reads:
      "Slide content and layout in the .pptx, including pictures, shapes and any optional fonts you select.",
    writes: "A local PDF of slide pages, or slide text in lightweight mode.",
  },
  {
    slug: "markdown-to-pdf",
    reads:
      "Headings, paragraphs, lists, and simple pipe tables. Image links are skipped.",
    writes: "A PDF of that text.",
  },
  {
    slug: "csv-to-pdf",
    reads: "The rows and comma-separated columns in the file.",
    writes: "A PDF table. The first row is the header.",
  },
  {
    slug: "rotate-pdf",
    reads: "One PDF and the rotation you set.",
    writes: "One rotated PDF.",
  },
  {
    slug: "crop-pdf",
    reads: "One PDF, the crop box, and the pages you choose.",
    writes:
      "A cropped PDF. Page boxes keep selectable text and can leave content outside the box in the file. Page pictures keep only the JPEG of the box.",
  },
  {
    slug: "add-watermark",
    reads:
      "One PDF and the watermark text, opacity, position, and rotation you set.",
    writes: "One PDF with that text drawn on the pages.",
  },
  {
    slug: "add-page-numbers",
    reads:
      "Your selected PDFs in list order and the numbering settings you set.",
    writes: "One numbered PDF, or a ZIP of PDFs with continuous Bates labels.",
  },
  {
    slug: "add-headers-footers",
    reads: "One PDF and the header and footer text you type.",
    writes: "One PDF with that text on each page.",
  },
  {
    slug: "privacy-risk-scanner",
    reads:
      "The text layer and document structure used to find identifiers such as Aadhaar, PAN, GST, IFSC, UPI, cards, emails, and phones, plus metadata and hidden text notes.",
    writes:
      "A report on this page. A download is a rasterized PDF of the hits you confirm.",
  },
  {
    slug: "privacy-inspector",
    reads:
      "Metadata, attachments, JavaScript, form values, incremental leftovers, hidden text, and image EXIF.",
    writes:
      "A report on this page. A download is a new PDF with the sanitize options you confirm.",
  },
  {
    slug: "remove-metadata",
    reads: "Supported document properties on one PDF.",
    writes: "A PDF with those properties cleared.",
  },
  {
    slug: "view-metadata",
    reads: "Supported document properties on one PDF.",
    writes:
      "Nothing. The properties stay on this page, and the file on disk is unchanged.",
  },
  {
    slug: "extract-text",
    reads:
      "The text layer. Pages with no selectable text can be read with on-device English OCR.",
    writes: "Text you copy or download. The original PDF is unchanged.",
  },
  {
    slug: "password-protect-pdf",
    reads: "One PDF and the password you type. The password is not stored.",
    writes: "An AES-256 protected PDF.",
  },
  {
    slug: "unlock-pdf",
    reads:
      "One protected PDF and the password you type. The password is not stored.",
    writes: "An unlocked PDF.",
  },
  {
    slug: "find-redact-pii",
    reads: "The text layer, and the matches you confirm.",
    writes:
      "A rasterized PDF of the confirmed regions, with a pass or fail from the text layer.",
  },
  {
    slug: "redact-pdf",
    reads: "The page regions you select.",
    writes: "A PDF with those regions rasterized.",
  },
  {
    slug: "flatten-pdf",
    reads: "AcroForm fields on one PDF.",
    writes: "A PDF with field values burned into the pages.",
  },
  {
    slug: "gst-invoice",
    reads: "The seller, buyer, and line items you type.",
    writes: "A PDF invoice. The form stays in this tab.",
  },
  {
    slug: "document-integrity",
    reads: "The file bytes, hashed as SHA-256 or SHA-512.",
    writes: "A fingerprint on this page. The file on disk is unchanged.",
  },
];

export function getToolPrivacy(slug: string) {
  return toolPrivacy.find((entry) => entry.slug === slug);
}
