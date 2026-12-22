import { tools, type ToolDefinition } from "@/config/tools";

export type ToolFaq = {
  question: string;
  answer: string;
};

export type ToolSeoContent = {
  slug: string;
  pageTitle: string;
  metaDescription: string;
  intro: string;
  steps: string[];
  faqs: ToolFaq[];
  relatedSlugs: string[];
};

export const toolSeo: ToolSeoContent[] = [
  {
    slug: "verify-pdf-signature",
    pageTitle: "Verify PDF Digital Signature Online",
    metaDescription:
      "Verify cryptographic PDF signatures locally. Check signed byte ranges, embedded certificates and later document revisions without uploading your PDF.",
    intro:
      "Check supported detached digital signatures against the PDF's signed bytes in your browser. Review certificate details and determine whether later data was added.",
    steps: [
      "Choose a digitally signed PDF.",
      "Select Verify signatures to check the signed bytes.",
      "Review each signature and its certificate, then download the JSON report if required.",
    ],
    faqs: [
      {
        question: "Does this confirm the signer's identity?",
        answer:
          "It verifies supported signatures using the embedded certificate. Certificate trust, revocation and trusted signing time require independent validation.",
      },
      {
        question: "Which signatures can I check?",
        answer:
          "Supported detached PKCS#7 and CAdES signatures using browser-supported cryptography. Other formats or unreadable signature dictionaries are reported as unable to verify.",
      },
      {
        question: "Can a PDF change after it is signed?",
        answer:
          "Yes. A valid signature can cover an earlier PDF revision. This tool reports additional bytes after the signed revision for further review.",
      },
    ],
    relatedSlugs: ["document-integrity", "privacy-inspector", "annotate-pdf"],
  },
  {
    slug: "pdf-accessibility-checker",
    pageTitle: "PDF Accessibility Checker Online",
    metaDescription:
      "Check PDF accessibility locally. Review tags, document language, title, selectable text and figure descriptions with page previews and a downloadable report.",
    intro:
      "Inspect a PDF for common accessibility issues in your browser. Review document metadata, page tags, selectable text and figure alternatives, and inspect the available tag order.",
    steps: [
      "Select a PDF from your device.",
      "Run the accessibility checks.",
      "Review flagged pages and compare the tag order with the page preview.",
      "Download the findings and verify manual checks with assistive technology.",
    ],
    faqs: [
      {
        question: "Does this certify PDF/UA or WCAG compliance?",
        answer:
          "No. It reports selected structural indicators. Reading order, meaningful image alternatives, contrast and other accessibility criteria require further testing.",
      },
      {
        question: "Can I check a scanned PDF?",
        answer:
          "Yes. Pages without selectable text are flagged for review. Blank pages may be intentional; scanned content may need OCR and accessible tags.",
      },
      {
        question: "Are my files or report uploaded?",
        answer:
          "No. Inspection, previews and JSON report generation happen locally in your browser.",
      },
    ],
    relatedSlugs: ["extract-text", "print-readiness", "bookmark-editor"],
  },
  {
    slug: "translate-pdf",
    pageTitle: "Translate PDF Online",
    metaDescription:
      "Translate selectable PDF text on your device in supported browsers. Download a PDF that retains page sizes and approximate layout without uploading your document.",
    intro:
      "Translate PDF text using your browser's on-device model while keeping page dimensions and approximate visual layout.",
    steps: [
      "Choose a PDF with selectable text (up to 20 pages and 25 MB).",
      "Choose the original and target languages.",
      "Translate locally, then download and review the flattened PDF.",
    ],
    faqs: [
      {
        question: "Is my document uploaded?",
        answer:
          "No. The browser may download language models, but PDFForge does not send document text to a translation service.",
      },
      {
        question: "Will the original layout be preserved?",
        answer:
          "Page dimensions remain the same and the tool attempts to keep images and text positions. Complex backgrounds, fonts, and longer translations may change the appearance. The output is image-based, without selectable text or interactive features.",
      },
      {
        question: "Can I translate scanned PDFs?",
        answer:
          "Only selectable, supported text is translated. Scanned images and rotated text may remain unchanged; use OCR first if needed.",
      },
      {
        question: "Which browsers can translate PDFs?",
        answer:
          "A browser with the on-device Translator API and a supported language pair is required. Recent desktop Chrome may support it, depending on your device.",
      },
    ],
    relatedSlugs: ["extract-text", "split-pdf", "pdf-to-word"],
  },
  {
    slug: "id-card-sheet",
    pageTitle: "ID Card Sheet Online",
    metaDescription:
      "Arrange front and back Aadhaar, PAN, or ID card images on one A4 PDF sheet for printing—processed locally on your device, no upload or account.",
    intro:
      "Create a printable ID card sheet from JPG or PNG images on your device.",
    steps: [
      "Choose a front image and, optionally, a back image.",
      "Set the card size, arrangement, spacing, and labels.",
      "Build the sheet, review the A4 preview, and download the PDF.",
    ],
    faqs: [
      {
        question: "Can I use just the front of a card?",
        answer:
          "Yes. The back image is optional. The tool creates one A4 portrait page with either one or two images.",
      },
      {
        question: "Will the images be cropped or stretched?",
        answer:
          "No. Each image keeps its proportions and fits inside the chosen width and height. Rotate sideways photos before building; trim unwanted photo backgrounds before choosing the images.",
      },
      {
        question: "How do I print at the chosen size?",
        answer:
          "Choose A4 paper and Actual size or 100% in your PDF reader's print dialog. Disable Fit to page. The dimensions describe each image's available box, so images with different proportions may leave space inside it.",
      },
    ],
    relatedSlugs: ["images-to-pdf", "scan-document", "print-readiness"],
  },
  {
    slug: "fill-pdf-forms",
    pageTitle: "Fill PDF Forms Online",
    metaDescription:
      "Fill existing PDF text fields, checkboxes, and dropdowns and download an editable copy—processed locally on your device, no upload or account.",
    intro:
      "Fill an existing AcroForm PDF without uploading the document or your answers.",
    steps: [
      "Choose a PDF containing existing fillable fields.",
      "Enter text, tick checkboxes, and choose dropdown options.",
      "Save the filled PDF, review its preview, and download your copy.",
    ],
    faqs: [
      {
        question: "Can I fill a scanned form?",
        answer:
          "Yes. Choose Fill flat or scanned form to place text, marks, and signatures directly on the pages. Placed additions become page content; existing form fields stay editable.",
      },
      {
        question: "Will the fields remain editable?",
        answer:
          "Yes. The downloaded PDF retains its form fields. Read-only fields and unsupported field types are kept unchanged; saving may invalidate existing digital signatures.",
      },
      {
        question: "Which field types and languages work?",
        answer:
          "Text and masked password fields, checkboxes, radio buttons, dropdowns, and list boxes are supported. Embedded fonts cover Latin, Greek, Cyrillic, and Hindi; choose a local font for other languages. XFA forms open in a separate editor, with some script and layout limitations.",
      },
      {
        question: "Can I fill multiple copies from a spreadsheet?",
        answer:
          "Yes, for PDFs with editable AcroForm fields. Save the sheet as UTF-8 CSV with field names as headers. Open Fill multiple copies from CSV to download one editable PDF per row in a ZIP. Empty cells preserve the template values. The limit is 100 data rows and 1 MB per CSV.",
      },
    ],
    relatedSlugs: ["annotate-pdf", "flatten-pdf", "document-packet"],
  },
  {
    slug: "document-packet",
    pageTitle: "Document Packet Builder Online",
    metaDescription:
      "Build court or audit PDF packets with cover pages, table of contents, and Bates numbering—processed locally on your device, no upload or account.",
    intro:
      "Prepare a numbered document packet with navigation to each source document.",
    steps: [
      "Select PDFs and arrange them in order.",
      "Edit the cover, section titles, and Bates settings.",
      "Build and preview the packet, then download it.",
    ],
    faqs: [
      {
        question: "Which pages get Bates numbers?",
        answer:
          "Every page receives a label, including the cover and all contents pages.",
      },
      {
        question: "How does the contents page work?",
        answer:
          "Each entry links to the first page of its document and shows its page range and starting Bates label. Long lists continue onto additional contents pages.",
      },
      {
        question: "What happens to form fields?",
        answer:
          "Filled form fields become static page content when added to the packet. A section bookmark is created for each source PDF.",
      },
    ],
    relatedSlugs: ["merge-pdf", "bookmark-editor", "add-page-numbers"],
  },
  {
    slug: "print-readiness",
    pageTitle: "Check PDF Print Readiness Online Free: No Upload",
    metaDescription:
      "Inspect PDF page sizes, bleed, trim boxes, and resolution before sending files to print—processed locally on your device, no upload or account.",
    intro:
      "Inspect paper dimensions and preview pages that may need attention before you print.",
    steps: [
      "Choose a PDF from your device.",
      "Run the print readiness check.",
      "Select a page to see its measurements, findings, and preview.",
    ],
    faqs: [
      {
        question: "How are paper sizes compared?",
        answer:
          "The check compares visible sheet dimensions with the most common size, allowing about one millimetre of variation. In a tie, the first matching size is the reference.",
      },
      {
        question: "Which images are flagged?",
        answer:
          "The check looks for images drawn over at least a quarter of the page with an estimated resolution below 150 pixels per inch at actual size.",
      },
      {
        question: "How do I review a rotation?",
        answer:
          "Select the flagged page and check the preview. A rotation can be intentional, especially for a chart or landscape insert.",
      },
    ],
    relatedSlugs: ["organize-pdf", "rotate-pdf", "crop-pdf"],
  },
  {
    slug: "bookmark-editor",
    pageTitle: "Bookmark Editor Online",
    metaDescription:
      "Add, rename, reorder, and nest clickable PDF outline bookmarks and table of contents—processed locally on your device, no upload or account.",
    intro:
      "Give readers a chapter outline they can navigate from their PDF viewer’s bookmarks panel.",
    steps: [
      "Choose a PDF and review its outline.",
      "Add bookmarks or select a title to edit its name, page, order, or level.",
      "Download the PDF and open its bookmarks panel.",
    ],
    faqs: [
      {
        question: "Can I start with an empty outline?",
        answer: "Yes. Add the first bookmark and choose its destination page.",
      },
      {
        question: "How do I group chapters?",
        answer:
          "Move a bookmark below its intended parent and choose Nest under previous. Its children move with it.",
      },
      {
        question: "Where are bookmarks saved?",
        answer:
          "The downloaded PDF contains the outline for viewers that support PDF bookmarks.",
      },
    ],
    relatedSlugs: ["organize-pdf", "merge-pdf", "add-page-numbers"],
  },
  {
    slug: "compare-pdf",
    pageTitle: "Compare PDF Online",
    metaDescription:
      "Compare two PDFs side by side or with visual diff overlays to spot every text and layout change—processed locally on your device, no upload or account.",
    intro:
      "Compare PDF lines up pages using selectable text and suggests matches for scans using page thumbnails. Review inserted pages, removed pages and word changes in the side-by-side previews.",
    steps: [
      "Select the original and revised PDF.",
      "Compare the documents locally.",
      "Choose a comparison to see its original and revised page numbers. An added or removed page has a preview on just one side.",
      "For an uncertain scan match, choose the corresponding page and select Apply page match. Review the images and extracted word changes side by side.",
    ],
    faqs: [
      {
        question: "Are either of my PDFs uploaded?",
        answer:
          "No. Rendering and text comparison run locally in this tab, using self-hosted assets.",
      },
      {
        question: "Does this compare scanned text or every visual difference?",
        answer:
          "Thumbnails help pair scanned pages. The word diff uses selectable text. Review the previews to check scanned wording, pictures, signatures and formatting.",
      },
      {
        question: "How are inserted pages handled?",
        answer:
          "After a cover is inserted, original page 1 can line up with revised page 2. A change limited to a printed page number is labeled Page label changed. For similar-looking scans, choose the corresponding revised page or mark the original as unmatched. Reset page matches restores the automatic alignment.",
      },
    ],
    relatedSlugs: ["document-integrity", "annotate-pdf", "privacy-inspector"],
  },
  {
    slug: "annotate-pdf",
    pageTitle: "Annotate and Sign PDF Online",
    metaDescription:
      "Highlight text, add comments, draw shapes, and place visual signatures on any PDF—processed locally on your device, no upload or account.",
    intro:
      "Add visible content to PDF pages while keeping the original page content. Place overlays in the preview, adjust their position, and download the annotated copy.",
    steps: [
      "Choose a PDF from your device.",
      "Select a page and an annotation or visual signature type.",
      "Place the overlay in the preview and adjust its size or position.",
      "Review your additions and export the annotated PDF.",
    ],
    faqs: [
      {
        question: "Is a drawn signature a digital certificate signature?",
        answer:
          "No. Drawn, typed, and uploaded signatures add a visible mark. They do not verify identity or provide certificate-based digital signing.",
      },
      {
        question: "Can a highlight or text box hide sensitive information?",
        answer:
          "No. The original content stays underneath. Use PDFForge’s redaction tool when information must be removed.",
      },
      {
        question: "Can I edit existing text or preserve a digital signature?",
        answer:
          "This tool adds overlays; it does not replace existing PDF text. Saving an edited PDF can invalidate existing digital signatures.",
      },
    ],
    relatedSlugs: ["compare-pdf", "redact-pdf", "add-watermark"],
  },
  {
    slug: "merge-pdf",
    pageTitle: "Merge PDF Online",
    metaDescription:
      "Merge PDF files without uploading by combining and reordering documents in your browser—processed locally on your device, no upload or account.",
    intro:
      "Combine PDFs into one file. Your files stay on this device, and each page keeps its original size.",
    steps: [
      "Add two or more PDF files from your device.",
      "Reorder them with the move buttons if the sequence is wrong.",
      "Choose Merge PDFs and wait for local processing to finish.",
      "Download the combined PDF, then clear the session if you are done.",
    ],
    faqs: [
      {
        question: "Does merging upload my PDFs?",
        answer:
          "No. Merge PDF reads files with the browser File API and builds the result in a same-origin worker on this device.",
      },
      {
        question: "Can I mix page sizes in one merged file?",
        answer:
          "Yes. Each source page keeps its own dimensions. Letter, A4, and custom sizes can sit in the same output.",
      },
      {
        question: "What happens if a file is password-protected?",
        answer:
          "Merge PDF rejects encrypted files with a clear error. Unlock that file first if you know the password.",
      },
    ],
    relatedSlugs: ["split-pdf", "organize-pdf", "compress-pdf"],
  },
  {
    slug: "compress-pdf",
    pageTitle: "Compress PDF Online",
    metaDescription:
      "Compress PDF files offline to shrink file size with adjustable image quality and DPI—processed locally on your device, no upload or account.",
    intro:
      "Compress PDF runs in this tab. Lossless rewrite resaves the file and keeps selectable text. Page pictures redraw each page as a JPEG, which shrinks scans and removes selectable text.",
    steps: [
      "Select one PDF from your device.",
      "Choose lossless rewrite or page pictures.",
      "For page pictures, choose smaller, balanced, or clearer.",
      "Compress locally and download the PDF.",
    ],
    faqs: [
      {
        question: "Does compression upload my PDF?",
        answer:
          "No. The file is read in this tab. The download is created here.",
      },
      {
        question: "Will the rewrite always be smaller?",
        answer:
          "No. A PDF that is already compact can come out the same size. In that case the download is your original file.",
      },
      {
        question: "When should I use page pictures?",
        answer:
          "Use page pictures for scans and photo-heavy files. Selectable text, links, and form fields are not kept in that mode.",
      },
    ],
    relatedSlugs: ["merge-pdf", "split-pdf", "organize-pdf"],
  },
  {
    slug: "repair-pdf",
    pageTitle: "Repair PDF Online",
    metaDescription:
      "Fix damaged or unreadable PDF files by rebuilding cross-reference tables and page trees—processed locally on your device, no upload or account.",
    intro:
      "Repair PDF runs in this tab. Rebuild pages copies each readable page into a new PDF and keeps selectable text when the page content survives. Recover pictures redraws pages as JPEGs when the file structure will not rebuild.",
    steps: [
      "Select one PDF from your device.",
      "Choose rebuild pages or recover pictures.",
      "Repair locally and read the page count and any skipped pages.",
      "Download the new PDF.",
    ],
    faqs: [
      {
        question: "Does repair upload my PDF?",
        answer:
          "No. The file is read in this tab. The download is created here.",
      },
      {
        question: "Will every damaged file open after repair?",
        answer:
          "No. Rebuild copies pages this browser can read. Recover pictures draws pages it can render, up to 80. If neither mode can read a page, that file cannot be repaired here.",
      },
      {
        question: "Are signatures and forms kept?",
        answer:
          "Digital signatures do not survive. Forms, attachments, outlines, and JavaScript are not kept as working features. Recover pictures also drops selectable text.",
      },
    ],
    relatedSlugs: ["compress-pdf", "unlock-pdf", "flatten-pdf"],
  },
  {
    slug: "split-pdf",
    pageTitle: "Split PDF Online",
    metaDescription:
      "Split a PDF into individual pages or custom page ranges without uploading files—processed locally on your device, no upload or account.",
    intro:
      "Split PDF is for pulling chapters, invoices, or single pages out of a larger file. Choose extract, custom ranges, or every page, then save locally.",
    steps: [
      "Select one PDF from your device.",
      "Pick extract, split by ranges, or split every page.",
      "Enter valid page ranges when that mode needs them.",
      "Run Split PDF and download the PDF or ZIP result.",
    ],
    faqs: [
      {
        question: "When do I get a ZIP instead of one PDF?",
        answer:
          "Range mode and every-page mode create multiple files and pack them in a ZIP. Extract mode returns a single PDF.",
      },
      {
        question: "Are overlapping ranges allowed?",
        answer:
          "No. Invalid or overlapping ranges are rejected before processing so you can correct them.",
      },
      {
        question: "Does splitting remove the unused pages from disk?",
        answer:
          "The original file on your computer is unchanged. Only the downloaded output contains the pages you asked for.",
      },
    ],
    relatedSlugs: ["merge-pdf", "organize-pdf", "compress-pdf"],
  },
  {
    slug: "organize-pdf",
    pageTitle: "Organize PDF Online",
    metaDescription:
      "Reorder, rotate, duplicate, and delete PDF pages with live thumbnails in your browser—processed locally on your device, no upload or account.",
    intro:
      "Organize PDF is a visual editor for page order. Check for likely blank pages, review each suggestion, then choose what to remove. Thumbnails stay in this tab, keyboard controls match drag-and-drop, and undo covers recent edits in the session.",
    steps: [
      "Open one PDF to load its page thumbnails.",
      "Optionally find likely blank pages and review the flagged thumbnails before selecting them.",
      "Reorder, rotate, or delete pages as needed.",
      "Use undo if a recent change was a mistake.",
      "Save the organized PDF and download it locally.",
    ],
    faqs: [
      {
        question: "Can I restore a deleted page?",
        answer:
          "Yes, while this session is open. Undo reverses recent organize actions until you leave or clear the tool.",
      },
      {
        question: "Will blank-page detection remove pages automatically?",
        answer:
          "No. It flags likely blank pages in this browser. Review the thumbnails and select only the pages you want to delete. Faint content can be missed or flagged, so check the result before saving.",
      },
      {
        question: "Do rotations stay in the saved PDF?",
        answer:
          "Yes. Page rotations are written into the downloaded file, not only shown in the preview.",
      },
      {
        question: "Is there a page limit?",
        answer:
          "The limit is your device memory. Large files show a warning; only visible thumbnails render at once.",
      },
    ],
    relatedSlugs: ["merge-pdf", "split-pdf", "compress-pdf"],
  },
  {
    slug: "images-to-pdf",
    pageTitle: "JPG & PNG Images to PDF Online Free: No Upload",
    metaDescription:
      "Convert JPG and PNG photos into a single PDF with custom page size and margins—processed locally on your device, no upload or account.",
    intro:
      "Images to PDF builds a document from photos or scans on this device. Transparent PNGs sit on a white page, and you can reorder images before creating the file.",
    steps: [
      "Add JPG, JPEG, or PNG files.",
      "Reorder images if the page sequence should change.",
      "Set page size, orientation, margins, and fit.",
      "Create the PDF and download it locally.",
    ],
    faqs: [
      {
        question: "Which image types are supported?",
        answer:
          "JPG, JPEG, and PNG. Other formats are rejected during local validation.",
      },
      {
        question: "What happens to transparent PNG backgrounds?",
        answer:
          "Transparency is flattened onto a white page so printers and viewers show a predictable background.",
      },
      {
        question: "Can I keep each image’s original pixel size?",
        answer:
          "Yes. Choose original-size layout when you do not want A4 or Letter fitting.",
      },
    ],
    relatedSlugs: ["scan-document", "pdf-to-images", "merge-pdf"],
  },
  {
    slug: "scan-document",
    pageTitle: "Scan Document Online",
    metaDescription:
      "Capture camera or photo scans, auto-crop perspective, and build searchable OCR PDFs—processed locally on your device, no upload or account.",
    intro:
      "Scan Document is for paper on a desk, not for files you already have as PDF. Capture or import a photo, flatten the page, add more pages, then download a local PDF. OCR stays on this device and is English-only.",
    steps: [
      "Open the camera or import JPG/PNG photos from the gallery.",
      "Adjust the four corners if the auto-edge outline is wrong, then add the page.",
      "Repeat for more pages and choose whether to run on-device OCR.",
      "Create the PDF and download it. Camera frames and OCR text stay in this tab.",
    ],
    faqs: [
      {
        question: "Does scanning upload my photos?",
        answer:
          "No. Camera frames, gallery files, warped pages, and OCR text stay in this browser tab. There is no document upload API.",
      },
      {
        question: "Is the PDF searchable?",
        answer:
          "If you leave on-device OCR enabled, English text is added as an invisible layer. Accuracy varies with lighting, handwriting, and language. You can turn OCR off for a faster image-only PDF.",
      },
      {
        question: "Why can’t I use the camera?",
        answer:
          "The camera needs a secure context (HTTPS or localhost) and permission. Import from gallery still works if the camera is blocked.",
      },
    ],
    relatedSlugs: ["images-to-pdf", "extract-text", "privacy-inspector"],
  },
  {
    slug: "pdf-to-images",
    pageTitle: "PDF to JPG & PNG Images Online Free: No Upload",
    metaDescription:
      "Export PDF pages as high-resolution JPG or PNG images or a single ZIP archive—processed locally on your device, no upload or account.",
    intro:
      "PDF to Images is for previews, slides, or archives that need pictures instead of a PDF. Rendering happens on this device and can use more memory at high resolution.",
    steps: [
      "Select a PDF from your device.",
      "Choose JPG or PNG and the pages to export.",
      "Set resolution or quality, noting the large-export warning.",
      "Download individual images or a ZIP of every selected page.",
    ],
    faqs: [
      {
        question: "Is the output searchable text?",
        answer:
          "No. This tool rasterizes pages into images. Use Extract Text if you need the text layer.",
      },
      {
        question: "Why is there a high-resolution warning?",
        answer:
          "Large canvases can exhaust mobile memory. Lower DPI if the browser slows down or the export fails.",
      },
      {
        question: "Are filenames in the ZIP consistent?",
        answer:
          "Yes. Pages are named in a stable page-number pattern so you can sort them after download.",
      },
    ],
    relatedSlugs: ["pdf-to-html", "images-to-pdf", "extract-text"],
  },
  {
    slug: "pdf-to-word",
    pageTitle: "PDF to Word Online",
    metaDescription:
      "Convert PDF text and tables into an editable Word DOCX document in your browser—processed locally on your device, no upload or account.",
    intro:
      "Export selectable text to a Word document on this device. Optional English OCR can read scanned pages. Complex layouts, fonts, and graphics may look different in the result.",
    steps: [
      "Select a PDF from your device.",
      "Choose all pages or a custom range.",
      "Optionally include page pictures for scans.",
      "Convert locally and download the .docx file.",
    ],
    faqs: [
      {
        question: "Does conversion upload my PDF?",
        answer:
          "No. Text extraction, packaging, and download run in this browser tab.",
      },
      {
        question: "Will the Word file match the PDF layout exactly?",
        answer:
          "No. Text, optional English OCR, and optional page pictures are assembled into .docx. Complex layouts, custom fonts, and vector art can differ. Spot-check in Word or LibreOffice.",
      },
      {
        question: "What about scanned pages?",
        answer:
          "Pages without selectable text run on-device English OCR unless you turn that option off. You can also include page pictures, or prepare the scan with Scan Document first.",
      },
    ],
    relatedSlugs: ["pdf-to-html", "pdf-to-excel", "extract-text"],
  },
  {
    slug: "pdf-to-excel",
    pageTitle: "PDF to Excel Online",
    metaDescription:
      "Extract PDF tables and structured rows into an editable Excel XLSX spreadsheet—processed locally on your device, no upload or account.",
    intro:
      "PDF to Excel is for invoices, lists, and reports that already have a text layer. One sheet lists every line. Pages that look tabular get another sheet with split columns.",
    steps: [
      "Open a PDF that contains selectable text.",
      "Choose the pages to export.",
      "Convert locally in this tab.",
      "Download the .xlsx file and review columns in a spreadsheet app.",
    ],
    faqs: [
      {
        question: "Are tables detected perfectly?",
        answer:
          "No. Columns are guessed from horizontal gaps in the text layer. Merged cells, ruling lines, and scans without text can be wrong. Always review the sheet.",
      },
      {
        question: "Does this keep formulas?",
        answer:
          "No. PDFForge writes values as text. There are no Excel formulas in the output.",
      },
      {
        question: "Is the file uploaded for conversion?",
        answer: "No. The workbook is assembled with JSZip in this tab.",
      },
    ],
    relatedSlugs: ["pdf-to-word", "extract-text", "pdf-to-html"],
  },
  {
    slug: "pdf-to-ppt",
    pageTitle: "PDF to PowerPoint Online",
    metaDescription:
      "Turn PDF pages into an editable PowerPoint PPTX presentation in your browser—processed locally on your device, no upload or account.",
    intro:
      "PDF to PowerPoint is for turning a document into slides you can present. With page pictures on, each slide is a raster of that page. With pictures off, slide text comes from the text layer only.",
    steps: [
      "Select a PDF.",
      "Choose pages and whether to include page pictures.",
      "Convert locally.",
      "Download the .pptx and open it in PowerPoint or LibreOffice.",
    ],
    faqs: [
      {
        question: "Are objects on the slide editable?",
        answer:
          "Page pictures are images, not native shapes. Text-only mode is editable but will not match the original layout.",
      },
      {
        question: "Does this use a conversion server?",
        answer: "No. Slides are packaged as Office Open XML in this browser.",
      },
      {
        question: "Why might a slide be blank?",
        answer:
          "The page had no selectable text, OCR was turned off or found nothing, and page pictures were also off. Leave OCR or pictures enabled for scans.",
      },
    ],
    relatedSlugs: ["pdf-to-images", "pdf-to-word", "pdf-to-html"],
  },
  {
    slug: "pdf-to-html",
    pageTitle: "PDF to HTML Online",
    metaDescription:
      "Export PDF content into clean, self-contained HTML for web publishing or archiving—processed locally on your device, no upload or account.",
    intro:
      "PDF to HTML is for a readable local copy you can open in any browser. It is not a pixel-perfect clone of print CSS. Scanned pages need pictures or an OCR text layer.",
    steps: [
      "Choose a PDF from your device.",
      "Select pages and optionally include page pictures.",
      "Convert locally.",
      "Download the HTML file and open it from disk.",
    ],
    faqs: [
      {
        question: "Does the HTML call a CDN?",
        answer:
          "No. The file is self-contained. Page pictures, if included, are embedded as data URLs and can make the file large.",
      },
      {
        question: "Will links and forms work?",
        answer:
          "Text links that appear in the PDF text layer are not automatically turned into HTML anchors. Forms stay as visible text if they were in the text layer.",
      },
      {
        question: "Is JavaScript added to the download?",
        answer: "No. The export is static HTML and CSS only.",
      },
    ],
    relatedSlugs: ["extract-text", "pdf-to-word", "pdf-to-images"],
  },
  {
    slug: "word-to-pdf",
    pageTitle: "Word to PDF Online",
    metaDescription:
      "Convert Word DOCX files to PDF using an in-browser LibreOffice WASM engine—processed locally on your device, no upload or account.",
    intro:
      "Word to PDF uses LibreOffice on your device to lay out paragraphs, tables, pictures, headers and footers. You can supply the document’s fonts and check its page breaks in the PDF preview.",
    steps: [
      "Select a .docx file from your device.",
      "Read the fidelity note before you convert.",
      "Choose Create PDF and wait for local processing to finish.",
      "Review the PDF preview, then download it. The original Word file stays unchanged.",
    ],
    faqs: [
      {
        question: "Does Word to PDF upload the document?",
        answer:
          "The document and any fonts you choose are processed on your device. The first layout conversion downloads the rendering software.",
      },
      {
        question: "Will the PDF look like the Word file?",
        answer:
          "The layout renderer uses the saved page setup and keeps ordinary text selectable. Substituted fonts can change line wrapping or page breaks. Add the original font files in the conversion options and check the preview.",
      },
      {
        question: "Which Word files work?",
        answer:
          "Use a .docx file. Older .doc files are not Office Open XML and are not accepted.",
      },
    ],
    relatedSlugs: ["pdf-to-word", "markdown-to-pdf", "excel-to-pdf"],
  },
  {
    slug: "excel-to-pdf",
    pageTitle: "Excel to PDF Online",
    metaDescription:
      "Convert Excel XLSX spreadsheets into print-ready PDFs with preserved layout—processed locally on your device, no upload or account.",
    intro:
      "Excel to PDF uses the workbook’s print settings. Review the preview for chart labels, formatted dates, totals and page breaks. To include cells outside the print area, change that area in the workbook.",
    steps: [
      "Select an .xlsx file from your device.",
      "Keep Preserve document layout selected to use the workbook’s print settings.",
      "Choose Create PDF.",
      "Review the printed sheets in the preview and download the PDF.",
    ],
    faqs: [
      {
        question: "Are formulas calculated in the browser?",
        answer:
          "Layout conversion calculates supported formulas locally. Excel-specific functions and external data can produce different results. Lightweight conversion uses the values saved in the file.",
      },
      {
        question: "Do charts appear in the PDF?",
        answer:
          "Layout conversion prints supported charts and pictures inside printed regions. A hidden sheet or a chart outside the print area can be missing from the PDF.",
      },
      {
        question: "Which Excel files work?",
        answer: "Use .xlsx. Older .xls workbooks are not accepted.",
      },
    ],
    relatedSlugs: ["csv-to-pdf", "pdf-to-excel", "word-to-pdf"],
  },
  {
    slug: "powerpoint-to-pdf",
    pageTitle: "PowerPoint to PDF Online",
    metaDescription:
      "Convert PowerPoint PPTX slide decks to PDF in your browser with no server upload—processed locally on your device, no upload or account.",
    intro:
      "PowerPoint to PDF prints the slide layout, including slides made entirely of pictures. Check fonts and object positions in the PDF preview. Animations and transitions are static in the PDF.",
    steps: [
      "Select a .pptx file from your device.",
      "Keep Preserve document layout selected to include the slide design.",
      "Choose Create PDF.",
      "Preview the slides and download the PDF.",
    ],
    faqs: [
      {
        question: "Is each slide a picture in the PDF?",
        answer:
          "Each printed slide becomes a PDF page with its text and visuals. Ordinary slide text stays selectable and pictures keep their placement.",
      },
      {
        question: "Does speaker notes text get included?",
        answer:
          "The PDF exports slide pages. Speaker notes stay in the presentation.",
      },
      {
        question: "Which PowerPoint files work?",
        answer: "Use .pptx. Older .ppt files are not accepted.",
      },
    ],
    relatedSlugs: ["pdf-to-ppt", "word-to-pdf", "images-to-pdf"],
  },
  {
    slug: "markdown-to-pdf",
    pageTitle: "Convert Markdown to PDF Online Free: No Upload",
    metaDescription:
      "Render Markdown documents with headings, code blocks, and tables to clean PDFs—processed locally on your device, no upload or account.",
    intro:
      "Markdown to PDF writes headings, paragraphs, lists, and simple pipe tables. Images are skipped, and raw HTML is reduced to its text.",
    steps: [
      "Select a .md or .markdown file.",
      "Read the text-fidelity note.",
      "Choose Create PDF.",
      "Download the PDF.",
    ],
    faqs: [
      {
        question: "Are images embedded?",
        answer:
          "No. Markdown image links are skipped. The PDF contains the surrounding text.",
      },
      {
        question: "Which table syntax works?",
        answer:
          "Pipe tables with a separator row become a PDF table. Other layouts stay as paragraphs.",
      },
      {
        question: "Does this upload the Markdown file?",
        answer:
          "No. The file is read in this tab and the PDF is downloaded here.",
      },
    ],
    relatedSlugs: ["word-to-pdf", "pdf-to-html", "extract-text"],
  },
  {
    slug: "csv-to-pdf",
    pageTitle: "Convert CSV to PDF Table Online Free: No Upload",
    metaDescription:
      "Format CSV spreadsheets into clean, paginated PDF tables ready to share or print—processed locally on your device, no upload or account.",
    intro:
      "CSV to PDF reads comma-separated rows on this device and writes them as a table. The first row is the header. Wide tables with more than six columns are written as text lines.",
    steps: [
      "Select a .csv file from your device.",
      "Read the table-fidelity note.",
      "Choose Create PDF.",
      "Download the PDF.",
    ],
    faqs: [
      {
        question: "How are columns split?",
        answer:
          "Columns split on commas. Quoted fields can contain commas. Semicolon-separated files stay in one column.",
      },
      {
        question: "Is the first row special?",
        answer: "Yes. The first non-empty row is drawn as the table header.",
      },
      {
        question: "Does CSV to PDF upload the file?",
        answer: "No. Parsing and PDF creation stay in this tab.",
      },
    ],
    relatedSlugs: ["excel-to-pdf", "pdf-to-excel", "word-to-pdf"],
  },
  {
    slug: "rotate-pdf",
    pageTitle: "Rotate PDF Online",
    metaDescription:
      "Rotate individual or all PDF pages 90, 180, or 270 degrees permanently with live previews—processed locally on your device, no upload or account.",
    intro:
      "Rotate PDF fixes sideways scans without reprinting. You can target custom pages, preview the change, then download a new file.",
    steps: [
      "Select the PDF that needs rotation.",
      "Choose all pages or enter a custom page list.",
      "Pick 90, 180, or 270 degrees and preview.",
      "Rotate locally and download the result.",
    ],
    faqs: [
      {
        question: "Does rotation change page size?",
        answer:
          "The media box stays the same; content is rotated. A landscape page rotated 90 degrees appears portrait.",
      },
      {
        question: "Can I rotate only page 2?",
        answer: "Yes. Use custom pages and enter 2, or a range such as 2-4.",
      },
      {
        question: "Is this the same as Organize PDF?",
        answer:
          "Rotate PDF is for orientation only. Organize PDF also reorders and deletes pages.",
      },
    ],
    relatedSlugs: ["organize-pdf", "crop-pdf", "add-watermark"],
  },
  {
    slug: "crop-pdf",
    pageTitle: "Crop PDF Online",
    metaDescription:
      "Trim PDF page margins or visually crop regions across selected or all pages—processed locally on your device, no upload or account.",
    intro:
      "Crop PDF runs in this tab. Draw one box, then apply it to all pages or a range. Page boxes resize the page and keep selectable text, but content outside the box can remain in the file. Page pictures keep only the cropped JPEG.",
    steps: [
      "Select one PDF from your device.",
      "Draw a crop box on the preview, or type percents.",
      "Choose page boxes or page pictures, and which pages to crop.",
      "Crop locally and download the PDF.",
    ],
    faqs: [
      {
        question: "Does cropping upload my PDF?",
        answer:
          "No. The file, the box, and the download stay in this browser tab.",
      },
      {
        question: "Does page boxes remove the cut-off content?",
        answer:
          "No. Page boxes change the visible page size. Content outside the box can still be in the file. Use page pictures when you need that content gone.",
      },
      {
        question: "Can I crop only some pages?",
        answer:
          "Yes. Choose custom pages and enter a list such as 1-3, 5. Unselected pages keep their original size.",
      },
    ],
    relatedSlugs: ["rotate-pdf", "organize-pdf", "redact-pdf"],
  },
  {
    slug: "add-watermark",
    pageTitle: "Add Watermark Online",
    metaDescription:
      "Stamp custom text watermarks across PDF pages with adjustable opacity and angle—processed locally on your device, no upload or account.",
    intro:
      "Add Watermark is for draft, confidential, or sample labels. The mark is drawn as page content you can preview before saving.",
    steps: [
      "Open the PDF you want to mark.",
      "Enter watermark text and set opacity, position, and rotation.",
      "Preview the stamp on a page.",
      "Process locally and download the watermarked PDF.",
    ],
    faqs: [
      {
        question: "Is a watermark the same as encryption?",
        answer:
          "No. A watermark is visible labeling. Use Password Protect PDF if you need AES-256 access control.",
      },
      {
        question: "Can I use an image logo instead of text?",
        answer:
          "This tool stamps text only. Image watermarks are not in the current local feature set.",
      },
      {
        question: "Does PDFForge add its own watermark?",
        answer: "No. Output contains only the text you enter.",
      },
    ],
    relatedSlugs: ["add-headers-footers", "add-page-numbers", "rotate-pdf"],
  },
  {
    slug: "add-page-numbers",
    pageTitle: "Add Page Numbers to PDF Online Free: No Upload",
    metaDescription:
      "Insert customizable page numbers in any corner or footer of your PDF document—processed locally on your device, no upload or account.",
    intro:
      "Add page numbers to one PDF or Bates labels across a batch. Review the sequence before saving; processing stays in your browser.",
    steps: [
      "Select one PDF or an ordered batch.",
      "Choose position, starting number, and number format. Bates mode adds a prefix and minimum digit width.",
      "Review the Bates sequence for each file.",
      "Apply numbering locally and download the PDF or ZIP of numbered PDFs.",
    ],
    faqs: [
      {
        question: "Can numbering start at 5?",
        answer:
          "Yes. Set the starting number so the first processed page shows 5, then increments.",
      },
      {
        question: "Will numbers cover existing footers?",
        answer:
          "They draw on top of page content at the position you pick. Move them if they collide with existing text.",
      },
      {
        question: "Are Roman numerals supported?",
        answer:
          "Use the format control for the styles this tool offers. Unsupported styles are not listed in the menu.",
      },
    ],
    relatedSlugs: ["add-headers-footers", "add-watermark", "organize-pdf"],
  },
  {
    slug: "add-headers-footers",
    pageTitle: "Add PDF Headers & Footers Online Free: No Upload",
    metaDescription:
      "Add custom headers, footers, dates, page titles, and Bates-style labels across PDF pages—processed locally on your device, no upload or account.",
    intro:
      "Headers and footers are for titles, dates, or file names that should appear on every page. The text is drawn locally and is not a metadata field.",
    steps: [
      "Open a PDF.",
      "Enter header and footer text.",
      "Preview placement on a sample page.",
      "Apply the text locally and download the result.",
    ],
    faqs: [
      {
        question: "Is header text stored as PDF metadata?",
        answer:
          "No. It is visible page content. Use View Metadata or Remove Metadata for document properties.",
      },
      {
        question: "Can the header differ on page 1?",
        answer:
          "This tool applies the same header and footer to the pages you process. Per-page exceptions are not included.",
      },
      {
        question: "Will this replace page numbers?",
        answer:
          "It can overlap numbers if both sit in the same corner. Place headers away from numbering or run one tool at a time.",
      },
    ],
    relatedSlugs: ["add-page-numbers", "add-watermark", "rotate-pdf"],
  },
  {
    slug: "remove-metadata",
    pageTitle: "Remove Metadata Online",
    metaDescription:
      "Strip author, title, creation date, producer, and hidden XMP metadata from PDFs—processed locally on your device, no upload or account.",
    intro:
      "Remove Metadata is a privacy cleanup for properties stored in the file catalog. It does not redact sentences on the page. Confirm the download no longer lists those fields.",
    steps: [
      "Select a PDF.",
      "Review which common properties this tool can clear.",
      "Run Remove Metadata locally.",
      "Download the cleaned file and optionally View Metadata to confirm.",
    ],
    faqs: [
      {
        question: "Does this hide text on the pages?",
        answer:
          "No. Only supported metadata fields are removed. Use Redact PDF to permanently remove visible regions.",
      },
      {
        question: "Which fields are cleared?",
        answer:
          "Common catalog properties such as title, author, subject, keywords, and producer where the file stores them.",
      },
      {
        question: "Are hidden attachments deleted?",
        answer:
          "This tool targets metadata, not embedded files. Attachments may remain.",
      },
    ],
    relatedSlugs: ["privacy-risk-scanner", "redact-pdf", "privacy-inspector"],
  },
  {
    slug: "privacy-risk-scanner",
    pageTitle: "Privacy Risk Scanner Online",
    metaDescription:
      "Scan PDFs for exposed Aadhaar, PAN, emails, phones, hidden text, and metadata leaks—processed locally on your device, no upload or account.",
    intro:
      "Privacy Risk Scanner is a local leak-and-identifier pass. It highlights text-layer matches, reports metadata and hidden text, then rasterizes confirmed hits so those tokens cannot be copied from the download.",
    steps: [
      "Drop a PDF from your device. The scan runs in this tab.",
      "Review highlighted identifiers and structure notes.",
      "Uncheck any match you want to keep visible.",
      "Download a redacted copy. Confirmed regions are rasterized and common metadata is stripped.",
    ],
    faqs: [
      {
        question: "Does the scanner upload my PDF?",
        answer:
          "No. Pattern matching, metadata inspection, and redaction run in this browser tab.",
      },
      {
        question: "Will every Aadhaar or card number be found?",
        answer:
          "Only selectable text is searched, with checksums for Aadhaar and payment cards. Scans without a text layer, split glyphs, or unusual spacing can miss hits. Use Redact PDF to draw a box instead.",
      },
      {
        question: "Is the download a guarantee of emptiness?",
        answer:
          "No. Confirmed tokens are rasterized black and common metadata is cleared. Unknown encodings, images of text, and some objects can remain. Spot-check the file before sharing.",
      },
    ],
    relatedSlugs: ["redact-pdf", "remove-metadata", "find-redact-pii"],
  },
  {
    slug: "privacy-inspector",
    pageTitle: "Inspect & Sanitize PDF Privacy Leaks Online Free",
    metaDescription:
      "Audit PDFs for hidden layers, annotations, scripts, and metadata, then sanitize them—processed locally on your device, no upload or account.",
    intro:
      "Privacy Inspector is a local leak scan. Review the report first. Sanitize writes a new file from an explicit checklist. It reduces what casual sharing exposes; it does not prove every hidden object is gone.",
    steps: [
      "Select a PDF from your device.",
      "Run Scan PDF and read the report.",
      "Choose which cleanup steps to apply.",
      "Sanitize locally and download the new file. Re-scan if you want a second look.",
    ],
    faqs: [
      {
        question: "Does the scan upload my PDF?",
        answer:
          "No. Inspection and sanitizing run in this tab and a same-origin worker.",
      },
      {
        question: "Is a clean report a guarantee?",
        answer:
          "No. The scanner covers common leak paths. Unknown encodings, custom objects, and some image metadata can remain.",
      },
      {
        question: "Does sanitize remove hidden sentences on the page?",
        answer:
          "Not by default. Use Redact PDF for selected visible regions. Sanitize focuses on metadata, attachments, JavaScript, form values, rewrite leftovers, and best-effort EXIF.",
      },
    ],
    relatedSlugs: ["privacy-risk-scanner", "remove-metadata", "redact-pdf"],
  },
  {
    slug: "view-metadata",
    pageTitle: "View Metadata Online",
    metaDescription:
      "Inspect PDF title, author, subject, keywords, XMP tags, and document properties—processed locally on your device, no upload or account.",
    intro:
      "View Metadata shows what the file claims about itself. Use it before sharing, or after Remove Metadata, to confirm what is still stored.",
    steps: [
      "Choose a PDF from your device.",
      "Select View metadata.",
      "Read the listed properties in this tab.",
      "Clear the file when you are finished. Nothing is sent away.",
    ],
    faqs: [
      {
        question: "Does viewing metadata create a download?",
        answer:
          "No. The tool only displays supported fields from the local file.",
      },
      {
        question: "Why is a field blank?",
        answer:
          "The PDF may not store that property, or it may use a structure this reader does not map.",
      },
      {
        question: "Can I edit metadata here?",
        answer:
          "Viewing is read-only. Remove Metadata clears supported fields; it does not offer arbitrary tag editing.",
      },
    ],
    relatedSlugs: ["privacy-inspector", "extract-text", "password-protect-pdf"],
  },
  {
    slug: "extract-text",
    pageTitle: "Extract Text from PDF Online Free: No Upload",
    metaDescription:
      "Copy or download plain text from every page of a PDF document in your browser—processed locally on your device, no upload or account.",
    intro:
      "Extract Text is for quotes, invoices, or notes. Selectable text comes from the PDF text layer. Pages with no text can run on-device English OCR in this tab.",
    steps: [
      "Select a PDF from your device.",
      "Optionally limit pages and leave OCR on for scans.",
      "Run Extract text.",
      "Copy what you need, then clear the file.",
    ],
    faqs: [
      {
        question: "Why is the result empty?",
        answer:
          "OCR may have found nothing, or it was turned off on a scan. Lighting, handwriting, and non-English pages reduce accuracy. Photograph paper with Scan Document if you need a searchable PDF.",
      },
      {
        question: "Is extracted text uploaded for analysis?",
        answer:
          "No. Text is read with PDF.js in this browser and never sent to PDFForge servers.",
      },
      {
        question: "Does order match the visual layout?",
        answer:
          "Order follows the PDF text layer, which can differ from how columns look on screen.",
      },
    ],
    relatedSlugs: ["scan-document", "view-metadata", "pdf-to-images"],
  },
  {
    slug: "password-protect-pdf",
    pageTitle: "Password Protect PDF with AES-256 Online Free",
    metaDescription:
      "Encrypt PDFs with AES-256 password protection and restrict printing or copying—processed locally on your device, no upload or account.",
    intro:
      "Password Protect PDF writes an encrypted copy using AES-256. Keep the password yourself; there is no account recovery if you forget it.",
    steps: [
      "Select an unlocked PDF.",
      "Enter and confirm an open password.",
      "Protect the file locally.",
      "Download the encrypted PDF and store the password separately.",
    ],
    faqs: [
      {
        question: "Is this really AES-256?",
        answer:
          "Yes. PDFForge uses pdf-lib-encrypt with AES-256. We do not claim AES-256 for other algorithms.",
      },
      {
        question: "Where is the password stored?",
        answer:
          "Only in memory for this operation. It is not written to logs, IndexedDB, or the service worker cache.",
      },
      {
        question: "Can I set owner and user passwords separately?",
        answer:
          "This tool applies the open password you enter. Distinct permission passwords are not offered.",
      },
    ],
    relatedSlugs: ["unlock-pdf", "flatten-pdf", "redact-pdf"],
  },
  {
    slug: "unlock-pdf",
    pageTitle: "Unlock PDF Online",
    metaDescription:
      "Remove owner and user password restrictions from a PDF you have permission to open—processed locally on your device, no upload or account.",
    intro:
      "Unlock PDF is for files you are allowed to open. AES-256 files that this stack supports become an unlocked download. Some AES-128 or unusual encodings cannot be rewritten as a vector PDF.",
    steps: [
      "Add the password-protected PDF.",
      "Enter the password you already know.",
      "Unlock the file locally.",
      "Download the unlocked copy if the password is accepted.",
    ],
    faqs: [
      {
        question: "What if the password is wrong?",
        answer:
          "The tool reports a wrong-password error. Nothing is uploaded and guessing is not done for you.",
      },
      {
        question: "Can PDFForge crack a password?",
        answer:
          "No. You must already know the password. Unlocking without it is not supported.",
      },
      {
        question: "Why might unlock still fail?",
        answer:
          "Some encryption revisions are unsupported. The UI explains when a file cannot be rewritten.",
      },
    ],
    relatedSlugs: ["password-protect-pdf", "flatten-pdf", "view-metadata"],
  },
  {
    slug: "redact-pdf",
    pageTitle: "Redact PDF Permanently Online Free: No Upload",
    metaDescription:
      "Permanently black out and flatten sensitive text, signatures, or areas on PDF pages—processed locally on your device, no upload or account.",
    intro:
      "Redact PDF is for irreversible removal of a region. Drawing a box without rasterizing would be unsafe, so selected pages are rebuilt as images with black fills.",
    steps: [
      "Open the PDF that contains sensitive regions.",
      "Select a page and mark the area to remove.",
      "Confirm the redaction preview.",
      "Process locally and download the redacted PDF.",
    ],
    faqs: [
      {
        question: "Can someone recover redacted text?",
        answer:
          "The selected region is rasterized and filled, so that text should not remain in the output text layer. Always spot-check the download.",
      },
      {
        question: "Why does the page become an image?",
        answer:
          "Permanent redaction requires replacing page content. Selectable text on that page is discarded by design.",
      },
      {
        question: "Does this replace metadata cleaning?",
        answer:
          "No. Redaction targets visible regions. Run Remove Metadata separately if properties also need clearing.",
      },
    ],
    relatedSlugs: [
      "privacy-risk-scanner",
      "remove-metadata",
      "find-redact-pii",
    ],
  },
  {
    slug: "find-redact-pii",
    pageTitle: "Find and Redact PII Online",
    metaDescription:
      "Auto-detect and permanently redact Aadhaar, PAN, emails, and phone numbers in PDFs—processed locally on your device, no upload or account.",
    intro:
      "Find and Redact PII is search-to-redact for HR, legal, and support files. Matches come from the selectable text layer. You confirm each hit, then PDFForge reuses the same raster redaction path as Redact PDF.",
    steps: [
      "Open a PDF that contains selectable text.",
      "Choose email, phone, ID-like numbers, and/or type a custom phrase.",
      "Find matches and confirm the highlights you want removed.",
      "Redact confirmed matches locally and download the new file.",
    ],
    faqs: [
      {
        question: "Does search upload the PDF?",
        answer: "No. Pattern matching and redaction run in this browser tab.",
      },
      {
        question: "Why did a known value not match?",
        answer:
          "Only the text layer is searched. Split glyphs, unusual spacing, or scanned pages without OCR can miss hits. Use Redact PDF to draw a box instead.",
      },
      {
        question: "Can confirmed text be copied from the output?",
        answer:
          "Confirmed regions are rasterized black on those pages, same as Redact PDF. Spot-check the download.",
      },
    ],
    relatedSlugs: ["privacy-risk-scanner", "redact-pdf", "privacy-inspector"],
  },
  {
    slug: "flatten-pdf",
    pageTitle: "Flatten PDF Online",
    metaDescription:
      "Flatten fillable PDF form fields and annotations into static, uneditable pages—processed locally on your device, no upload or account.",
    intro:
      "Flatten PDF is for completed forms you want to lock visually. Field widgets are flattened with pdf-lib. Not every annotation appearance is guaranteed.",
    steps: [
      "Select a PDF that contains AcroForm fields.",
      "Review that you want values baked into the pages.",
      "Flatten the form locally.",
      "Download the flattened PDF.",
    ],
    faqs: [
      {
        question: "Can I edit fields after flattening?",
        answer:
          "Filled values become page content. Recipients generally cannot type into those widgets anymore.",
      },
      {
        question: "Are comments and markup fully flattened?",
        answer:
          "This tool focuses on AcroForm fields. Remaining annotations may still exist.",
      },
      {
        question: "Does flattening encrypt the file?",
        answer:
          "No. Use Password Protect PDF if the flattened file also needs a password.",
      },
    ],
    relatedSlugs: ["document-integrity", "redact-pdf", "password-protect-pdf"],
  },
  {
    slug: "document-integrity",
    pageTitle: "Document Integrity Online",
    metaDescription:
      "Compute and compare SHA-256 or SHA-512 cryptographic hashes for any PDF file—processed locally on your device, no upload or account.",
    intro:
      "Document Integrity is a local checksum tool. Use it before you send a contract, after a download, or when you want to prove two copies are byte-for-byte the same. Hashes never leave this tab.",
    steps: [
      "Choose Fingerprint, Compare, or Verify Hash.",
      "Drop a file (or two files to compare). Any type is allowed.",
      "Read the SHA-256 or SHA-512 hex digest computed in this browser.",
      "Copy the hash or paste an expected value to confirm a match.",
    ],
    faqs: [
      {
        question: "Does hashing upload my file?",
        answer:
          "No. Web Crypto runs in this tab. There is no hash API and no server-side store.",
      },
      {
        question: "What does Compare tell me?",
        answer:
          "If two hashes match, every byte is the same. If they differ, the files are not identical. That is tamper detection, not a legal signature.",
      },
      {
        question: "Which hash should I paste to Verify?",
        answer:
          "A 64-character hex string is treated as SHA-256. A 128-character hex string is treated as SHA-512. Spaces and 0x prefixes are ignored.",
      },
    ],
    relatedSlugs: ["privacy-inspector", "password-protect-pdf", "flatten-pdf"],
  },
  {
    slug: "gst-invoice",
    pageTitle: "GST Invoice PDF Generator Online Free: No Upload",
    metaDescription:
      "Create compliant Indian GST tax invoice PDFs with CGST, SGST, IGST, and HSN codes—processed locally on your device, no upload or account.",
    intro:
      "GST Invoice is a local form for a tax invoice or bill of supply. Enter the supplier GSTIN, buyer, place of supply, and HSN or SAC lines. The browser splits CGST and SGST for supplies inside the same state, or charges IGST when the place of supply is different.",
    steps: [
      "Fill the seller, buyer, invoice, and item tabs. Load a saved template only if you stored one on this device.",
      "Check the compliance list and the live subtotal, tax, and grand total.",
      "Preview the invoice, then download the PDF. The file is created in this tab.",
      "Use Save Template if you want the form, not the PDF, kept in local storage.",
    ],
    faqs: [
      {
        question: "Does creating an invoice upload my GSTIN or buyer details?",
        answer:
          "No. Totals and the PDF are built in this browser. Save Template is optional and writes only the form fields to local storage on this device.",
      },
      {
        question: "When is the tax CGST and SGST instead of IGST?",
        answer:
          "If the supplier state and the place of supply match, the GST rate is split equally into CGST and SGST. If they differ, the full rate is IGST. A bill of supply has no tax.",
      },
      {
        question: "Is this a GST return filing tool?",
        answer:
          "No. It formats an invoice and checks that common fields are present. It does not connect to the GST portal or replace advice from your tax practitioner.",
      },
    ],
    relatedSlugs: ["document-integrity", "privacy-risk-scanner", "merge-pdf"],
  },
  {
    slug: "private-recipes",
    pageTitle: "PDF Workflows Online",
    metaDescription:
      "Chain merge, watermark, page numbers, and encryption into reusable PDF workflows—processed locally on your device, no upload or account.",
    intro:
      "Run several PDF steps in one workflow on your device. Choose the steps and their order, then download the result. Saved workflows contain settings only.",
    steps: [
      "Add one or more PDFs. Reorder them if you will merge.",
      "Add steps. Merge first for multiple files; password protect last.",
      "Run the workflow locally and download the output.",
      "Optionally opt in to save settings on this device. Passwords are never stored.",
    ],
    faqs: [
      {
        question: "Does a recipe upload my PDFs?",
        answer:
          "No. The chain runs in the same-origin worker already used by Merge, Edit, Sanitize, Flatten, and Protect.",
      },
      {
        question: "What is saved if I opt in?",
        answer:
          "Step types and non-secret options in localStorage. Not PDFs, filenames, extracted text, or passwords.",
      },
      {
        question: "Can a workflow split pages or redact content?",
        answer:
          "Use the Scan and redact PII step for detected personal information. To mark a region yourself, use Redact PDF. To extract pages or create separate PDFs from page ranges, use Split PDF.",
      },
    ],
    relatedSlugs: ["merge-pdf", "add-page-numbers", "password-protect-pdf"],
  },
];

export function getToolSeo(slug: string) {
  return toolSeo.find((entry) => entry.slug === slug);
}

export function getRelatedTools(slug: string): ToolDefinition[] {
  const seo = getToolSeo(slug);

  if (!seo) {
    return [];
  }

  return seo.relatedSlugs
    .map((relatedSlug) => tools.find((tool) => tool.slug === relatedSlug))
    .filter((tool): tool is ToolDefinition => Boolean(tool));
}

export function assertToolSeoCoverage() {
  return tools.every((tool) => Boolean(getToolSeo(tool.slug)));
}
