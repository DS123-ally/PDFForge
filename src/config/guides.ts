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
    updatedAt: "2026-12-19",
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
        heading:
          "Why you should scrub metadata before sending files externally",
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
          "Second, open the Remove Metadata tool in your browser and select your PDF. The file is processed locally, so no upload or account is required. The tool clears Author, Title, Subject, and Keywords, replaces Creator and Producer with PDFForge, resets the document dates, and removes XMP metadata streams.",
          "Third, if your PDF contains scanned photos, hidden layers, interactive form fields, or embedded attachments, inspect those separately. The Remove Metadata tool does not remove every kind of hidden content. Once the download finishes, re-open the cleaned PDF in View Metadata and inspect the pages before you share it.",
        ],
      },
      {
        id: "what-to-check-afterward",
        heading: "What metadata removal does not change",
        paragraphs: [
          "Removing metadata cleans file-level properties, not text or numbers printed on the visible page. If a header, footer, or signature block on page one includes your name or internal reference number, you should also redact or crop that content before sharing. Similarly, if the PDF was digitally signed with a cryptographic certificate, modifying the file to strip metadata will invalidate that signature—always keep your original signed copy archived separately.",
          "Check the downloaded copy itself, rather than trusting the settings you selected. Open it in View Metadata and compare the fields with the original. The Creator and Producer fields may say PDFForge, and document dates may be reset instead of absent. This is expected for the local remover. If a recipient requires those properties to be absent entirely, verify the file against their specific requirements before sending it.",
          "An image inside the PDF may have its own embedded metadata. The standard Remove Metadata action does not promise to strip every image's EXIF data, attachment, form value, annotation, or hidden layer. For a sensitive document, inspect these separately and review every visible page. Keep a private copy of the original while you check the output. Send only the downloaded copy after confirming both its visible content and the properties relevant to your use case.",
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
          "Remove Metadata clears standard document properties and XMP streams, but it does not remove annotations, attachments, scripts, or hidden page text. Inspect those separately before sharing.",
      },
    ],
  },
  {
    slug: "how-to-redact-pdf-properly",
    title: "How to redact a PDF properly (why black boxes are not enough)",
    metaTitle: "How to Redact a PDF Properly",
    metaDescription:
      "Drawing a black rectangle in a PDF leaves the underlying text selectable and searchable. Learn how true PDF redaction permanently removes sensitive data.",
    intro:
      "One of the most common—and costly—document security mistakes is drawing a black rectangle over sensitive text in a PDF editor or annotation tool. On screen it looks hidden, but anyone who opens the file can still highlight, copy, search, or extract the text underneath.",
    publishedAt: "2026-12-17",
    updatedAt: "2026-12-19",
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
          "Also remember that metadata, bookmarks, and embedded attachments can still hold sensitive names even after the page body is redacted. Use Remove Metadata for standard document properties, then inspect other hidden content separately before sharing.",
          "Scanned pages need a visual check because their text may be baked into an image. A successful text search tells you little about numbers that were never in the text layer. Examine the saved page at high zoom, including the edge of each blacked-out region. If a small part of a digit remains outside the selected area, make a new redacted copy from the original and check that output again.",
          "For a long packet, use a simple checklist while reviewing the saved file. Look for repeated names in page headers, references in tables, signatures on appendices, and identifiers in filenames or bookmarks. Search the extracted text for several distinct sensitive terms, not just one. The output check is part of the redaction process because no automatic pattern finder can reliably understand every context or every image.",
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
    metaTitle: "How to Mask Aadhaar and PAN Numbers in a PDF",
    metaDescription:
      "Detect and permanently mask Aadhaar, PAN, phone numbers, and emails in PDFs locally in your browser—zero uploads, no account required.",
    intro:
      "Whether you are submitting KYC documents, sharing bank statements with an accountant, or archiving HR onboarding packets, you often need to mask Aadhaar numbers, PAN numbers, or personal contact details without uploading your identity documents to an unknown server.",
    publishedAt: "2026-12-17",
    updatedAt: "2026-12-19",
    readingTime: "5 min read",
    primaryTool: {
      href: "/tools/mask-aadhaar-pan-pdf",
      label: "Mask Aadhaar and PAN in a PDF",
      description:
        "Search for identifiers, review highlights, and redact confirmed regions locally.",
    },
    relatedTools: [
      { href: "/tools/find-redact-pii", label: "Find and Redact PII" },
      { href: "/tools/privacy-risk-scanner", label: "Privacy Risk Scanner" },
      { href: "/tools/id-card-sheet", label: "ID Card Sheet (A4)" },
      { href: "/tools/redact-pdf", label: "Redact PDF" },
    ],
    sections: [
      {
        id: "why-masking-locally-matters",
        heading:
          "Why you should never upload Aadhaar or PAN PDFs to random sites",
        paragraphs: [
          "Identity documents such as Aadhaar cards, PAN cards, Form 16s, and bank statements contain high-value personal data. When you upload those files to a typical online PDF editor, a copy of your unmasked ID travels over the network and sits on a third-party server until their retention window expires.",
          "Processing KYC and tax PDFs locally in the browser eliminates that exposure. PDFForge runs pattern detection, OCR, and redaction inside your browser tab using WebAssembly and local workers—meaning the file never leaves your device.",
        ],
      },
      {
        id: "detect-aadhaar-pan-automatically",
        heading: "Step 1: Scan for Aadhaar, PAN, emails, and phone numbers",
        paragraphs: [
          "Open the Mask Aadhaar and PAN tool (or Privacy Risk Scanner if you want an audit report first). Select your PDF—whether it is a multi-page bank statement, a CA filing packet, or an onboarding form.",
          "The workspace searches selectable text for email, phone and ID-like patterns. For a PAN, enter the exact number in Custom phrase. Aadhaar numbers with spaces may also need an exact phrase or a manually drawn redaction. Review each match and skip false positives.",
        ],
      },
      {
        id: "mask-scanned-id-cards",
        heading:
          "Step 2: What if your Aadhaar or PAN is a scanned photo or JPG?",
        paragraphs: [
          "Many Aadhaar and PAN PDFs—especially photos taken on a phone—contain an image rather than selectable text. If a text-layer scan finds zero hits on an image-only PDF, you have two reliable options in PDFForge.",
          "First, you can open Redact PDF and visually draw redaction boxes over the first 8 digits of the Aadhaar number (leaving the last 4 digits visible if required for masked Aadhaar verification) or over the full PAN number. Second, if you are preparing front-and-back card photos for printing or submission, you can arrange them cleanly on an A4 page with ID Card Sheet and then redact the sensitive digits on the resulting PDF.",
        ],
      },
      {
        id: "verify-masked-pdf",
        heading: "Step 3: Verify the masked PDF before sharing",
        paragraphs: [
          "After applying redactions and downloading the masked PDF, open it and test that the masked digits cannot be highlighted or found with Ctrl+F. If the file came from a scanner or mobile app, inspect its metadata too. Remove Metadata clears document properties and XMP streams, but embedded photo EXIF data needs a separate check.",
          "Aadhaar and PAN patterns can appear with spaces, punctuation, or line breaks. Detection is a starting point, so compare the match list with the original document page by page. A zero-match result can mean the file contains only page images or that its text layer has an unusual layout. Do not treat zero matches as proof that the document is safe to share.",
          "If you are sending several files, check each exported PDF independently. A safe result for one statement does not establish that a second statement or a card image has been masked.",
          "Check every page, including repeated copies of an ID number in headers, tables, attachments, and appendix pages. A pattern scan can miss numbers split across text runs or printed inside an image. Zoom in on each redacted area and verify that no edge of a character remains visible. Save the result under a new name so you can compare it with the original without accidentally sending the original file.",
          "When a recipient needs only a masked Aadhaar number, confirm which digits they are authorized to receive before editing the file. If they need the full number for a specific process, a partially masked copy may be rejected. For PAN, ask whether the entire identifier or only part of it should be hidden. After choosing the required mask, download the output and review the actual saved file in a separate PDF viewer. Keep the unmodified source in a secure location for your own records.",
        ],
      },
    ],
    faqs: [
      {
        question: "Can PDFForge detect Aadhaar and PAN numbers automatically?",
        answer:
          "ID suggestions can find some numeric identifiers in selectable text. For a PAN, search for the exact value using Custom phrase. Check the document for missed or spaced identifiers and use Redact PDF when needed.",
      },
      {
        question: "How do I mask only the first 8 digits of an Aadhaar number?",
        answer:
          "Use Redact PDF to draw a box covering only the first 8 digits while leaving the final 4 digits visible, then apply redaction to permanently remove the covered digits.",
      },
      {
        question:
          "What if my Aadhaar or PAN PDF is a scanned image without selectable text?",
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

  return parts.join(" ").trim().split(/\s+/).filter(Boolean).length;
}
