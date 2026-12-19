export type GuideSection = {
  id: string;
  heading: string;
  paragraphs: string[];
};

export type GuideFaq = {
  question: string;
  answer: string;
};

export type GuideArticle = {
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  intro: string;
  publishedAt: string;
  updatedAt: string;
  readingTime: string;
  primaryTool: { href: string; label: string; description: string };
  relatedTools: Array<{ href: string; label: string }>;
  sections: GuideSection[];
  faqs: GuideFaq[];
};

export const guides: readonly GuideArticle[] = [
  {
    slug: "how-to-remove-metadata-from-pdf",
    title: "How to remove metadata from a PDF before sharing",
    metaTitle: "How to Remove Metadata from a PDF Before Sharing",
    metaDescription:
      "Learn what hidden metadata a PDF stores and how to strip author names, edit history, XMP tags, and EXIF data locally in your browser.",
    intro:
      "A PDF often carries far more information than what is visible on the page. Before emailing a contract, filing a court exhibit, or uploading a resume, stripping hidden metadata prevents accidental leaks of author names, software versions, timestamps, and embedded photo location data.",
    publishedAt: "2026-12-17",
    updatedAt: "2026-12-17",
    readingTime: "5 min read",
    primaryTool: {
      href: "/tools/remove-metadata",
      label: "Remove Metadata from PDF",
      description:
        "Strip document info fields and XMP metadata locally in your browser without uploading your file.",
    },
    relatedTools: [
      { href: "/tools/view-metadata", label: "View PDF Metadata" },
      { href: "/tools/privacy-inspector", label: "Privacy Inspector" },
      { href: "/tools/privacy-risk-scanner", label: "Privacy Risk Scanner" },
    ],
    sections: [
      {
        id: "what-metadata-is-hidden",
        heading: "What hidden metadata lives inside a PDF?",
        paragraphs: [
          "Every time you export a document from Microsoft Word, Google Docs, LibreOffice, or a scanner, the exporting program writes structured properties into the PDF header and catalog. The most common location is the Document Information Dictionary, which stores fields like Title, Author, Subject, Keywords, Creator, Producer, CreationDate, and ModDate. Even if you rename the file on your desktop, those internal fields keep the original author name, company template title, and exact creation timestamp.",
          "Modern PDFs also embed an XML-based XMP (Extensible Metadata Platform) stream. XMP can hold editing history, software build numbers, custom workflow tags, document IDs, and thumbnails. If your PDF includes photographs—such as a scanned ID card, receipt, or site photo—the embedded JPEG streams may still contain EXIF metadata including camera model, lens details, software version, and GPS coordinates.",
          "Beyond standard metadata, PDFs can also carry non-page data such as file attachments, JavaScript actions, form field values, and hidden annotations or comments. Removing visible text or renaming a file does not clear any of these structures.",
        ],
      },
      {
        id: "why-removing-metadata-matters",
        heading: "Why you should scrub metadata before sending files externally",
        paragraphs: [
          "In legal, accounting, and HR workflows, metadata leaks happen routinely. A draft agreement sent to an opposing party may still list the internal associate who wrote the first version, the internal matter code in the Title field, or timestamps showing when last-minute edits were made. For freelancers and job applicants, a portfolio or invoice exported from a personal machine can expose full legal names or local folder paths.",
          "Another common mistake is using a cloud-based metadata remover for sensitive documents. Uploading an unredacted contract or tax return to a third-party server just to delete an Author field defeats the purpose of privacy hygiene. A browser-based local tool lets you inspect and clean the file on your own device so the original bytes never leave your computer.",
        ],
      },
      {
        id: "step-by-step-cleanup",
        heading: "Step-by-step: how to inspect and remove PDF metadata locally",
        paragraphs: [
          "First, inspect what is currently inside your document using PDFForge's View Metadata tool or Privacy Inspector. Checking the fields beforehand tells you whether the PDF has standard Info dictionary entries, an XMP packet, embedded attachments, or image EXIF data.",
          "Second, open the Remove Metadata tool in your browser and select your PDF. Because PDFForge processes files locally using WebAssembly and pdf-lib, no upload occurs and no account is required. You can clear the Author, Title, Subject, Keywords, Creator, and Producer fields as well as strip the XMP metadata stream in one pass.",
          "Third, if your PDF contains scanned photos, hidden layers, interactive form fields, or embedded attachments, run the file through Privacy Inspector to sanitize those deeper structures as well. Once the download finishes, re-open the cleaned PDF in View Metadata to verify that the fields are blank before you attach it to an email or portal.",
        ],
      },
      {
        id: "what-to-check-afterward",
        heading: "What metadata removal does not change",
        paragraphs: [
          "Removing metadata cleans file-level properties, not text or numbers printed on the visible page. If a header, footer, or signature block on page one includes your name or internal reference number, you should also redact or crop that content before sharing. Similarly, if the PDF was digitally signed with a cryptographic certificate, modifying the file to strip metadata will invalidate that signature—always keep your original signed copy archived separately.",
        ],
      },
    ],
    faqs: [
      {
        question: "Does removing PDF metadata change how the pages look?",
        answer:
          "No. Stripping Info dictionary fields and XMP metadata removes hidden properties without altering page text, fonts, or layout.",
      },
      {
        question: "Can I check what metadata is in my PDF before deleting it?",
        answer:
          "Yes. Open the file in PDFForge's View Metadata or Privacy Inspector tool first to see existing Author, Title, date, and XMP entries locally.",
      },
      {
        question: "Does PDFForge upload my PDF to remove metadata?",
        answer:
          "No. All metadata inspection and removal runs locally in your browser tab with no server upload or account.",
      },
      {
        question: "Will stripping metadata remove hidden text or comments?",
        answer:
          "Standard metadata removal clears Info and XMP properties. To remove annotations, attachments, scripts, or hidden text, use Privacy Inspector or Redact PDF.",
      },
    ],
  },
  {
    slug: "how-to-redact-pdf-properly",
    title: "How to redact a PDF properly (why black boxes are not enough)",
    metaTitle: "How to Redact a PDF Properly (True Redaction Guide)",
    metaDescription:
      "Drawing a black rectangle in a PDF leaves the underlying text selectable and searchable. Learn how true PDF redaction permanently removes sensitive data.",
    intro:
      "One of the most common—and costly—document security mistakes is drawing a black rectangle over sensitive text in a PDF editor or annotation tool. On screen it looks hidden, but anyone who opens the file can still highlight, copy, search, or extract the text underneath.",
    publishedAt: "2026-12-17",
    updatedAt: "2026-12-17",
    readingTime: "6 min read",
    primaryTool: {
      href: "/tools/redact-pdf",
      label: "Redact PDF Permanently",
      description:
        "Black out sensitive areas and permanently remove underlying text in your browser without uploading.",
    },
    relatedTools: [
      { href: "/tools/find-redact-pii", label: "Find & Redact PII" },
      { href: "/tools/privacy-risk-scanner", label: "Privacy Risk Scanner" },
      { href: "/tools/flatten-pdf", label: "Flatten PDF" },
    ],
    sections: [
      {
        id: "why-black-boxes-fail",
        heading: "Why drawing a black box does not redact a PDF",
        paragraphs: [
          "A PDF is a layered container of drawing instructions, text operators, fonts, and images. When you use a highlighter, shape tool, or comment box to draw a black rectangle over a Social Security number, salary figure, or client name, the PDF viewer simply paints a black shape on top of the existing text layer. The original characters remain intact in the page's content stream.",
          "Anyone who receives that file can press Ctrl+F to search for the hidden word, drag a cursor across the black box to copy-paste the text into Notepad, or run a command-line text extractor to dump every character on the page. Even if you flatten annotations in a basic viewer, an annotation-only overlay may still leave underlying text or vector objects recoverable unless the page content itself is scrubbed or rasterized.",
        ],
      },
      {
        id: "what-true-redaction-does",
        heading: "What true PDF redaction actually does",
        paragraphs: [
          "True redaction destroys the underlying data inside the marked region rather than merely covering it up. Depending on the document structure, proper redaction removes the text operators and vector objects intersecting the redaction box, or redraws the redacted pages as flat images with the masked regions permanently burned in so no selectable text layer remains in those areas.",
          "When you redact a PDF in PDFForge, the tool renders the redacted pages cleanly and replaces the sensitive regions so the covered text cannot be selected, searched, or extracted from the downloaded file. Because everything runs locally in your browser's WebAssembly and canvas pipeline, the unredacted original document is never uploaded to a remote server.",
        ],
      },
      {
        id: "how-to-redact-step-by-step",
        heading: "How to redact a PDF safely in your browser",
        paragraphs: [
          "Start by opening PDFForge's Redact PDF tool (or Find & Redact PII if you want to automatically locate patterns like Aadhaar, PAN, emails, and phone numbers across many pages). Select the PDF from your device—your file stays in browser memory.",
          "Draw redaction boxes carefully over every sensitive name, account number, signature, or paragraph. Leave a slight margin around characters so ascenders, descenders, or kerning overhangs are completely covered. If the document is a multi-page bundle, review each page thumbnail to make sure repeated headers, footers, or margin notes do not leak the same identifier elsewhere.",
          "Apply the redactions and download the new PDF. Always keep your original unredacted file in a separate private folder, because true redaction is irreversible on the exported copy.",
        ],
      },
      {
        id: "verify-your-redaction",
        heading: "Always verify the exported PDF before sending",
        paragraphs: [
          "Never assume a redaction worked without testing the output file. Open the downloaded PDF in your browser or PDF reader and try three checks: drag your mouse across the blacked-out areas to confirm no text can be selected, use Ctrl+F to search for a word you redacted, and run the file through PDFForge's Extract Text or Privacy Risk Scanner tool to confirm the text layer is clean.",
          "Also remember that metadata, bookmarks, and embedded attachments can still hold sensitive names even after the page body is redacted. Pairing Redact PDF with Remove Metadata (or using the Send externally workflow) ensures both the visible pages and hidden properties are clean.",
        ],
      },
    ],
    faqs: [
      {
        question: "Why can people copy text from under a black box in a PDF?",
        answer:
          "Because shape and annotation tools only draw a visual layer on top of the PDF text stream. The underlying characters are still stored in the file unless they are permanently removed.",
      },
      {
        question: "Does PDFForge's Redact PDF tool permanently remove text?",
        answer:
          "Yes. Redacted pages are rewritten without the underlying selectable text in the redacted regions, so covered text cannot be copied or searched.",
      },
      {
        question: "Can I undo a redaction after downloading the PDF?",
        answer:
          "No. Once downloaded, the redacted output cannot be reversed. Always keep your original unredacted PDF stored separately.",
      },
      {
        question: "Is my unredacted PDF uploaded to a server?",
        answer:
          "No. All redaction happens locally in your browser using client-side processing with zero uploads or accounts.",
      },
    ],
  },
  {
    slug: "how-to-mask-aadhaar-pan-in-pdf",
    title: "How to mask Aadhaar and PAN numbers in a PDF",
    metaTitle: "How to Mask Aadhaar and PAN Numbers in a PDF Locally",
    metaDescription:
      "Detect and permanently mask Aadhaar, PAN, phone numbers, and emails in PDFs locally in your browser—zero uploads, no account required.",
    intro:
      "Whether you are submitting KYC documents, sharing bank statements with an accountant, or archiving HR onboarding packets, you often need to mask Aadhaar numbers, PAN numbers, or personal contact details without uploading your identity documents to an unknown server.",
    publishedAt: "2026-12-17",
    updatedAt: "2026-12-17",
    readingTime: "5 min read",
    primaryTool: {
      href: "/tools/find-redact-pii",
      label: "Find & Redact PII",
      description:
        "Automatically scan PDFs for Aadhaar, PAN, emails, and phone numbers and redact them locally.",
    },
    relatedTools: [
      { href: "/tools/privacy-risk-scanner", label: "Privacy Risk Scanner" },
      { href: "/tools/id-card-sheet", label: "ID Card Sheet (A4)" },
      { href: "/tools/redact-pdf", label: "Redact PDF" },
    ],
    sections: [
      {
        id: "why-masking-locally-matters",
        heading: "Why you should never upload Aadhaar or PAN PDFs to random sites",
        paragraphs: [
          "Identity documents such as Aadhaar cards, PAN cards, Form 16s, and bank statements contain high-value personal data. When you upload those files to a typical online PDF editor, a copy of your unmasked ID travels over the network and sits on a third-party server until their retention window expires.",
          "Processing KYC and tax PDFs locally in the browser eliminates that exposure. PDFForge runs pattern detection, OCR, and redaction inside your browser tab using WebAssembly and local workers—meaning the file never leaves your device.",
        ],
      },
      {
        id: "detect-aadhaar-pan-automatically",
        heading: "Step 1: Scan for Aadhaar, PAN, emails, and phone numbers",
        paragraphs: [
          "Open PDFForge's Find & Redact PII tool (or Privacy Risk Scanner if you want an audit report first). Select your PDF—whether it is a multi-page bank statement, a CA filing packet, or an onboarding form.",
          "The scanner checks the PDF text layer for structured patterns including 12-digit Aadhaar numbers (formatted with or without spaces), 10-character alphanumeric PAN numbers, email addresses, and phone numbers. Review each detected match in the list so you can confirm what should be masked and skip any false positives like invoice reference numbers.",
        ],
      },
      {
        id: "mask-scanned-id-cards",
        heading: "Step 2: What if your Aadhaar or PAN is a scanned photo or JPG?",
        paragraphs: [
          "Many Aadhaar and PAN PDFs—especially photos taken on a phone—contain an image rather than selectable text. If a text-layer scan finds zero hits on an image-only PDF, you have two reliable options in PDFForge.",
          "First, you can open Redact PDF and visually draw redaction boxes over the first 8 digits of the Aadhaar number (leaving the last 4 digits visible if required for masked Aadhaar verification) or over the full PAN number. Second, if you are preparing front-and-back card photos for printing or submission, you can arrange them cleanly on an A4 page with ID Card Sheet and then redact the sensitive digits on the resulting PDF.",
        ],
      },
      {
        id: "verify-masked-pdf",
        heading: "Step 3: Verify the masked PDF before sharing",
        paragraphs: [
          "After applying redactions and downloading the masked PDF, open it and test that the masked digits cannot be highlighted or found with Ctrl+F. If the file came from a scanner or mobile app, also consider running Remove Metadata to strip camera model, timestamps, and creator tags before sending it via email or WhatsApp.",
        ],
      },
    ],
    faqs: [
      {
        question: "Can PDFForge detect Aadhaar and PAN numbers automatically?",
        answer:
          "Yes. Find & Redact PII and Privacy Risk Scanner detect 12-digit Aadhaar patterns, 10-character PAN patterns, email addresses, and phone numbers in selectable PDF text.",
      },
      {
        question: "How do I mask only the first 8 digits of an Aadhaar number?",
        answer:
          "Use Redact PDF to draw a box covering only the first 8 digits while leaving the final 4 digits visible, then apply redaction to permanently remove the covered digits.",
      },
      {
        question: "What if my Aadhaar or PAN PDF is a scanned image without selectable text?",
        answer:
          "Use Redact PDF to draw visual redaction boxes over the sensitive areas, or run Scan Document with local English OCR first to add a text layer.",
      },
      {
        question: "Does PDFForge upload my Aadhaar or PAN card to any server?",
        answer:
          "No. Scanning, pattern matching, and redaction run 100% locally in your browser with no file uploads and no account.",
      },
    ],
  },
];

export function getGuide(slug: string) {
  return guides.find((guide) => guide.slug === slug);
}

export function countGuideWords(guide: GuideArticle): number {
  const parts = [
    guide.title,
    guide.intro,
    ...guide.sections.flatMap((section) => [
      section.heading,
      ...section.paragraphs,
    ]),
    ...guide.faqs.flatMap((faq) => [faq.question, faq.answer]),
  ];

  return parts
    .join(" ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}
