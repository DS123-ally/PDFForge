export type IndustryPage = {
  description: string;
  h1: string;
  intro: string;
  matchingNote: string;
  matchingPresetId: string;
  navLabel: string;
  presetId: string;
  slug: string;
  title: string;
  toolLinks: Array<{ href: string; label: string }>;
};

export const industries: readonly IndustryPage[] = [
  {
    slug: "ca-firms",
    navLabel: "CA firms",
    title: "Private PDF Tools for CA Firms (GST & Packets)",
    h1: "Private PDF Tools & Workflows for CA Firms",
    description:
      "Free local PDF tools for CA firms: generate GST invoices, scan for Aadhaar/PAN leaks, number client packets, and redact PDFs without uploading files.",
    intro:
      "Client returns, GST workings, and filing sets often leave the office. Send externally is the recipe to open first. It strips metadata, redacts confirmed identifiers, flattens the pages, watermarks the copy, and password-protects it in this browser. After redaction, the workspace shows a pass or fail from the text layer.",
    presetId: "send-externally",
    matchingPresetId: "number-a-packet",
    matchingNote:
      "Use Number a packet when the job is a merged, numbered set of PDFs.",
    toolLinks: [
      { href: "/tools/gst-invoice", label: "GST Invoice" },
      { href: "/tools/privacy-risk-scanner", label: "Privacy Risk Scanner" },
    ],
  },
  {
    slug: "law-firms",
    navLabel: "Law firms",
    title: "Private PDF Tools for Law Firms (Redact & Bates)",
    h1: "Private PDF Redaction & Packet Tools for Law Firms",
    description:
      "Free browser PDF tools for law firms: permanently redact client PII, strip hidden metadata, Bates-number bundles, and password-protect files locally.",
    intro:
      "Briefs, bundles, and correspondence can carry names, numbers, and hidden properties. Send externally is the recipe to open first. It strips metadata, redacts confirmed identifiers, flattens the pages, watermarks the copy, and password-protects it in this browser. After redaction, the workspace shows a pass or fail from the text layer.",
    presetId: "send-externally",
    matchingPresetId: "redact-a-copy",
    matchingNote:
      "Use Redact a copy when you need confirmed hits removed and the pages flattened.",
    toolLinks: [
      { href: "/tools/find-redact-pii", label: "Find and Redact PII" },
      { href: "/tools/redact-pdf", label: "Redact PDF" },
    ],
  },
  {
    slug: "hr",
    navLabel: "HR",
    title: "Private PDF Tools for HR Teams (No Upload)",
    h1: "Private PDF Sanitization & Redaction for HR Teams",
    description:
      "Free local PDF tools for HR teams: strip hidden metadata, redact employee PII, flatten offer letters, and password-protect PDFs without server uploads.",
    intro:
      "Offer letters, policies, and employee packets often leave HR with more in the file than the page shows. Send externally is the recipe to open first. It strips metadata, redacts confirmed identifiers, flattens the pages, watermarks the copy, and password-protects it in this browser. After redaction, the workspace shows a pass or fail from the text layer.",
    presetId: "send-externally",
    matchingPresetId: "clean-a-copy",
    matchingNote:
      "Use Clean a copy when you want properties, attachments, scripts, form values, and image EXIF removed from a shareable PDF.",
    toolLinks: [
      { href: "/tools/privacy-inspector", label: "Privacy Inspector" },
      { href: "/tools/remove-metadata", label: "Remove Metadata" },
    ],
  },
];

export function getIndustry(slug: string) {
  return industries.find((page) => page.slug === slug);
}
