import type { ToolSeoContent } from "@/config/tool-seo";

export const aadhaarPanPath = "/tools/mask-aadhaar-pan-pdf";

export const aadhaarPanSeo: ToolSeoContent = {
  slug: "mask-aadhaar-pan-pdf",
  pageTitle: "Mask Aadhaar and PAN in a PDF Online",
  metaDescription:
    "Mask Aadhaar and PAN numbers in a PDF on your device. Review matches or mark scanned pages manually before downloading a redacted copy.",
  intro:
    "Use the local redaction workspace to mask Aadhaar and PAN numbers before sharing a PDF. Search for an exact value or review ID suggestions, then check every page for missed identifiers.",
  steps: [
    "Open your PDF in the workspace. For a selectable PAN, enter the exact number as a custom phrase.",
    "Find matches and review each highlight. ID suggestions can miss numbers with spaces or different formats.",
    "For scanned pages, try local OCR or use Redact PDF to draw a box over the sensitive digits.",
    "Redact accepted matches, download the copy, and check it in a PDF viewer before sharing.",
  ],
  faqs: [
    {
      question: "Does masking upload my identity document?",
      answer: "No. Searching and redacting run in your browser on your device.",
    },
    {
      question: "Can I mask only the first eight Aadhaar digits?",
      answer:
        "Use Redact PDF to mark the first eight digits while leaving the last four visible. Review the saved copy to confirm the selection.",
    },
    {
      question: "What if the PAN or Aadhaar number is not found?",
      answer:
        "Search for the exact text as a custom phrase, try OCR for scanned pages, or draw a redaction box in Redact PDF. Check all pages manually.",
    },
  ],
  relatedSlugs: ["find-redact-pii", "redact-pdf", "privacy-risk-scanner"],
};
