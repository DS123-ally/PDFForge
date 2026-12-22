export const directoryGroups = [
  "Organize",
  "Edit",
  "Convert",
  "Privacy",
  "Security",
  "Business",
] as const;

export const toolCategories = ["All", ...directoryGroups] as const;

export type ToolCategory = Exclude<(typeof toolCategories)[number], "All">;

export type ToolDefinition = {
  slug: string;
  title: string;
  shortDescription: string;
  description: string;
  category: ToolCategory;
  acceptsMultiple: boolean;
  acceptedFileTypes: Array<
    "csv" | "docx" | "image" | "markdown" | "pdf" | "pptx" | "xlsx" | "any"
  >;
};

export const tools: ToolDefinition[] = [
  {
    slug: "verify-pdf-signature",
    title: "Verify PDF Signature",
    shortDescription:
      "Check cryptographic signatures and signed PDF revisions.",
    description:
      "Verify supported detached digital signatures locally, inspect embedded certificates and identify data added after signing.",
    category: "Security",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "pdf-accessibility-checker",
    title: "PDF Accessibility Checker",
    shortDescription:
      "Review PDF tags, language, text alternatives and reading order.",
    description:
      "Inspect accessibility indicators and review page structure locally, with a downloadable report of issues and manual checks.",
    category: "Organize",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "translate-pdf",
    title: "Translate PDF",
    shortDescription:
      "Translate PDF text locally while retaining approximate layout.",
    description:
      "Translate selectable PDF text on your device in supported browsers and download a flattened PDF with approximate text placement.",
    category: "Convert",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "id-card-sheet",
    title: "ID Card Sheet",
    shortDescription: "Place front and back images together on one A4 sheet.",
    description:
      "Size and align card images, review an A4 preview, and download a printable PDF locally.",
    category: "Organize",
    acceptsMultiple: true,
    acceptedFileTypes: ["image"],
  },
  {
    slug: "fill-pdf-forms",
    title: "Fill PDF Forms",
    shortDescription: "Fill form fields or place answers on scanned forms.",
    description:
      "Fill existing PDF form fields locally, preview the saved copy, and download an editable PDF.",
    category: "Edit",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "document-packet",
    title: "Document Packet Builder",
    shortDescription:
      "Combine PDFs with a cover, contents, bookmarks, and Bates labels.",
    description:
      "Arrange documents into one navigable PDF packet and preview the finished copy locally.",
    category: "Organize",
    acceptsMultiple: true,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "print-readiness",
    title: "Print Readiness Check",
    shortDescription:
      "Review paper sizes, page rotations, and low-resolution images.",
    description:
      "Check a PDF before printing and inspect flagged pages in your browser.",
    category: "Organize",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "bookmark-editor",
    title: "Bookmark Editor",
    shortDescription: "Create and arrange a PDF’s navigation outline.",
    description:
      "Add page bookmarks, rename sections, and nest chapters before downloading your PDF.",
    category: "Organize",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "compare-pdf",
    title: "Compare PDF",
    shortDescription: "Review two PDFs side by side with a local text diff.",
    description:
      "Line up pages using text and scan thumbnails, adjust uncertain matches, and review insertions, removals and word changes on this device.",
    category: "Edit",
    acceptsMultiple: true,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "annotate-pdf",
    title: "Annotate and Sign PDF",
    shortDescription: "Add text, highlights, images, and visual signatures.",
    description:
      "Place annotations and drawn, typed, or uploaded signatures locally, then download a PDF. Visual signatures do not provide certificate-based digital signing.",
    category: "Edit",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "merge-pdf",
    title: "Merge PDF",
    shortDescription: "Combine multiple PDF files into one.",
    description:
      "Combine PDFs in the order you want. Everything happens locally in your browser.",
    category: "Organize",
    acceptsMultiple: true,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "compress-pdf",
    title: "Compress PDF",
    shortDescription: "Rewrite a PDF, or redraw pages as smaller pictures.",
    description:
      "Shrink a PDF in this browser. A lossless rewrite keeps selectable text. Page pictures shrink scans and drop selectable text.",
    category: "Organize",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "repair-pdf",
    title: "Repair PDF",
    shortDescription: "Rebuild a readable PDF, or recover pages as pictures.",
    description:
      "Copy readable pages into a new PDF in this browser. When the file structure will not rebuild, redraw the pages that can be drawn.",
    category: "Organize",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "private-recipes",
    title: "PDF Workflows",
    shortDescription: "Run several PDF steps as a workflow or recipe.",
    description:
      "Choose files once and run steps such as merge, page numbers, watermark, and password protection. Save settings only if you opt in.",
    category: "Organize",
    acceptsMultiple: true,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "split-pdf",
    title: "Split PDF",
    shortDescription: "Extract pages into separate files.",
    description:
      "Choose individual pages or ranges and export them as separate PDF files.",
    category: "Organize",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "organize-pdf",
    title: "Organize PDF",
    shortDescription: "Reorder, rotate, or find likely blank pages.",
    description:
      "Arrange PDF pages visually, check for likely blank scans, and choose which pages to remove before saving.",
    category: "Organize",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "scan-document",
    title: "Scan Document",
    shortDescription: "Camera or photos to a clean, searchable PDF.",
    description:
      "Capture or import a page, flatten the perspective locally, then optionally run on-device OCR. Nothing is uploaded.",
    category: "Convert",
    acceptsMultiple: true,
    acceptedFileTypes: ["image"],
  },
  {
    slug: "images-to-pdf",
    title: "Images to PDF",
    shortDescription: "Turn JPG and PNG images into a PDF.",
    description:
      "Arrange images and choose page size, orientation, margins, and fit.",
    category: "Convert",
    acceptsMultiple: true,
    acceptedFileTypes: ["image"],
  },
  {
    slug: "pdf-to-images",
    title: "PDF to Images",
    shortDescription: "Export PDF pages as JPG or PNG.",
    description:
      "Choose pages, output format, and resolution, then download images locally.",
    category: "Convert",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "pdf-to-word",
    title: "PDF to Word",
    shortDescription: "Export text to Word; complex layouts may change.",
    description:
      "Build a Word document from the PDF text layer in this browser. Optionally embed page pictures. Nothing is uploaded.",
    category: "Convert",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "pdf-to-excel",
    title: "PDF to Excel",
    shortDescription: "Export PDF lines and detected columns to .xlsx.",
    description:
      "Write spreadsheet rows from selectable PDF text. Lines with clear gaps become extra columns on a page sheet.",
    category: "Convert",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "pdf-to-ppt",
    title: "PDF to PowerPoint",
    shortDescription: "Make one slide per PDF page as a local .pptx.",
    description:
      "Create a PowerPoint file in this tab. Page pictures become slides; if pictures are off, slide text comes from the text layer.",
    category: "Convert",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "pdf-to-html",
    title: "PDF to HTML",
    shortDescription: "Save PDF pages as a local HTML file.",
    description:
      "Export headings, paragraphs, simple tables, and optional page pictures to HTML that stays on this device.",
    category: "Convert",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "word-to-pdf",
    title: "Word to PDF",
    shortDescription:
      "Export Word pages with text, pictures, headers and footers.",
    description:
      "Use the local Office renderer to print your document to PDF. Preview the pages and add original fonts if you need them.",
    category: "Convert",
    acceptsMultiple: false,
    acceptedFileTypes: ["docx"],
  },
  {
    slug: "excel-to-pdf",
    title: "Excel to PDF",
    shortDescription: "Export a workbook using its saved print layout.",
    description:
      "Print workbook pages with formatted cells, pictures and supported charts. Preview the print area, page orientation, headers and footers.",
    category: "Convert",
    acceptsMultiple: false,
    acceptedFileTypes: ["xlsx"],
  },
  {
    slug: "powerpoint-to-pdf",
    title: "PowerPoint to PDF",
    shortDescription: "Export slides with their pictures and layout.",
    description:
      "Create static PDF pages with the slide dimensions, positioned text, backgrounds, pictures and shapes. Preview each slide before downloading.",
    category: "Convert",
    acceptsMultiple: false,
    acceptedFileTypes: ["pptx"],
  },
  {
    slug: "markdown-to-pdf",
    title: "Markdown to PDF",
    shortDescription: "Turn a Markdown file into PDF text.",
    description:
      "Write headings, paragraphs, lists, and simple pipe tables to a PDF. Images are skipped.",
    category: "Convert",
    acceptsMultiple: false,
    acceptedFileTypes: ["markdown"],
  },
  {
    slug: "csv-to-pdf",
    title: "CSV to PDF",
    shortDescription: "Turn comma-separated rows into a PDF table.",
    description:
      "Read a CSV file in this browser and write the rows as a PDF table. The first row is the header.",
    category: "Convert",
    acceptsMultiple: false,
    acceptedFileTypes: ["csv"],
  },
  {
    slug: "rotate-pdf",
    title: "Rotate PDF",
    shortDescription: "Rotate selected pages precisely.",
    description:
      "Preview pages, choose their orientation, and save the corrected PDF.",
    category: "Edit",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "crop-pdf",
    title: "Crop PDF",
    shortDescription: "Trim pages to a box, or redraw the box as a picture.",
    description:
      "Draw a crop box in this browser. Page boxes keep selectable text. Page pictures remove content outside the box.",
    category: "Edit",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "add-watermark",
    title: "Add Watermark",
    shortDescription: "Place custom text across PDF pages.",
    description:
      "Add a text watermark with opacity, position, and rotation controls.",
    category: "Edit",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "add-page-numbers",
    title: "Add Page Numbers",
    shortDescription: "Number pages or apply Bates labels across a PDF batch.",
    description:
      "Add page numbers or continuous Bates labels across ordered PDFs, entirely locally.",
    category: "Edit",
    acceptsMultiple: true,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "add-headers-footers",
    title: "Add Headers and Footers",
    shortDescription: "Add repeated header and footer text.",
    description:
      "Apply simple header and footer text to every page without uploading the PDF.",
    category: "Edit",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "privacy-risk-scanner",
    title: "Privacy Risk Scanner",
    shortDescription:
      "Detect Aadhaar, PAN, cards, emails, and hidden data, then download a redacted copy.",
    description:
      "Scan a PDF locally for Aadhaar, PAN, cards, emails, IFSC, hidden metadata, and invisible text, then download a rasterized redacted copy. Nothing is uploaded.",
    category: "Privacy",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "privacy-inspector",
    title: "Privacy Inspector",
    shortDescription: "Audit a PDF for leaks, then sanitize a local copy.",
    description:
      "Scan metadata, attachments, JavaScript, form values, leftovers, hidden text, and image EXIF on this device, then optionally write a cleaned copy.",
    category: "Privacy",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "remove-metadata",
    title: "Remove Metadata",
    shortDescription: "Clear common private document properties.",
    description:
      "Review and remove supported PDF metadata without uploading the document.",
    category: "Privacy",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "view-metadata",
    title: "View Metadata",
    shortDescription: "Inspect common PDF document properties.",
    description:
      "Read supported document metadata privately, directly in your browser.",
    category: "Privacy",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "extract-text",
    title: "Extract Text",
    shortDescription: "Copy selectable text from PDF pages.",
    description:
      "Extract text-layer content locally. Pages without selectable text can run on-device English OCR.",
    category: "Privacy",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "password-protect-pdf",
    title: "Password Protect PDF",
    shortDescription: "Lock a PDF with AES-256 encryption.",
    description:
      "Apply ISO 32000 AES-256 password protection locally. PDFForge never stores the password.",
    category: "Security",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "unlock-pdf",
    title: "Unlock PDF",
    shortDescription: "Remove a password you already know.",
    description:
      "Open a protected PDF with the password you supply, then save an unlocked local copy.",
    category: "Security",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "find-redact-pii",
    title: "Find and Redact PII",
    shortDescription: "Search emails, phones, IDs, or a phrase, then redact.",
    description:
      "Find text-layer matches locally, confirm each highlight, then rasterize so those tokens cannot be copied from the output.",
    category: "Security",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "redact-pdf",
    title: "Redact PDF",
    shortDescription: "Permanently remove selected page regions.",
    description:
      "Rasterize selected areas so the original text cannot be recovered from the output.",
    category: "Security",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "flatten-pdf",
    title: "Flatten PDF",
    shortDescription: "Burn form fields into the page.",
    description:
      "Flatten AcroForm fields locally so values become ordinary page content.",
    category: "Security",
    acceptsMultiple: false,
    acceptedFileTypes: ["pdf"],
  },
  {
    slug: "gst-invoice",
    title: "GST Invoice",
    shortDescription: "Create a tax invoice or bill of supply as a local PDF.",
    description:
      "Fill seller, buyer, and line items in this browser. CGST, SGST, and IGST are calculated on device, then you download the PDF. Nothing is uploaded.",
    category: "Business",
    acceptsMultiple: false,
    acceptedFileTypes: [],
  },
  {
    slug: "document-integrity",
    title: "Document Integrity",
    shortDescription: "Fingerprint, compare, or verify a file hash locally.",
    description:
      "Hash any file in this tab with SHA-256 or SHA-512. Compare two copies for tamper detection, or check a file against a hash you already have. Nothing is uploaded.",
    category: "Security",
    acceptsMultiple: true,
    acceptedFileTypes: ["any"],
  },
];

export function getTool(slug: string) {
  return tools.find((tool) => tool.slug === slug);
}

// Presentation only: every tool remains registered and available at its existing URL.
const mainToolSlugs = [
  "merge-pdf",
  "split-pdf",
  "organize-pdf",
  "compress-pdf",
  "images-to-pdf",
  "pdf-to-images",
  "add-watermark",
  "add-page-numbers",
  "remove-metadata",
  "password-protect-pdf",
] as const;

export const mainTools = mainToolSlugs.map((slug) => {
  const tool = getTool(slug);
  if (!tool) throw new Error(`Unknown main tool: ${slug}`);
  return tool;
});
export const advancedTools = tools.filter(
  (tool) => !mainTools.some((mainTool) => mainTool.slug === tool.slug),
);

export const toolCollections = [
  {
    id: "main-tools",
    title: "Main tools",
    description:
      "Start here for everyday PDF tasks, from merging pages to protecting a file.",
    tools: mainTools,
  },
  {
    id: "advanced-tools",
    title: "Advanced tools",
    description:
      "Convert Office files, recognize scanned text, redact content, or run a PDF workflow.",
    tools: advancedTools,
  },
] as const;

export const toolsInDisplayOrder = [...mainTools, ...advancedTools];
