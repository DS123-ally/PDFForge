import { toolsInDisplayOrder, type ToolDefinition } from "@/config/tools";

// Task-specific phrases keep conversion direction and security actions explicit.
export const toolSearchAliases: Readonly<Record<string, readonly string[]>> = {
  "merge-pdf": ["join pdf", "combine pdf", "combine files", "join documents"],
  "split-pdf": ["extract pages", "separate pages", "divide pdf"],
  "organize-pdf": ["reorder pages", "delete pages", "remove blank pages"],
  "compress-pdf": [
    "reduce size",
    "smaller pdf",
    "shrink pdf",
    "reduce file size",
  ],
  "images-to-pdf": ["jpg to pdf", "jpeg to pdf", "png to pdf", "photos to pdf"],
  "pdf-to-images": [
    "pdf to jpg",
    "pdf to jpeg",
    "pdf to png",
    "export pictures",
  ],
  "word-to-pdf": ["docx to pdf", "doc to pdf"],
  "pdf-to-word": ["pdf to docx", "pdf to doc"],
  "verify-pdf-signature": [
    "verify digital signature",
    "signature validation",
    "check signed PDF",
    "certificate verification",
    "signed document integrity",
  ],
  "pdf-accessibility-checker": [
    "check accessibility",
    "PDF UA",
    "WCAG",
    "screen reader",
    "reading order",
    "document tags",
    "alt text",
    "tagged PDF",
  ],
  "translate-pdf": [
    "translate document",
    "pdf translator",
    "change pdf language",
  ],
  "excel-to-pdf": ["xlsx to pdf", "spreadsheet to pdf"],
  "pdf-to-excel": ["pdf to xlsx", "pdf to spreadsheet"],
  "powerpoint-to-pdf": ["ppt to pdf", "pptx to pdf", "slides to pdf"],
  "pdf-to-ppt": ["pdf to powerpoint", "pdf to pptx", "pdf to slides"],
  "annotate-pdf": [
    "sign pdf",
    "add signature",
    "highlight pdf",
    "write on pdf",
  ],
  "fill-pdf-forms": ["fill form", "fill out forms", "complete form"],
  "password-protect-pdf": ["encrypt pdf", "lock pdf", "add password"],
  "unlock-pdf": ["decrypt pdf", "remove password"],
  "redact-pdf": ["black out text", "hide sensitive text", "redact areas"],
  "find-redact-pii": [
    "redact personal information",
    "redact emails",
    "redact phone numbers",
  ],
  "remove-metadata": ["remove author", "strip metadata", "clear properties"],
  "view-metadata": ["document properties", "view author"],
  "extract-text": ["copy text", "pdf to text", "ocr", "recognize text"],
  "scan-document": ["camera scan", "scan photos", "scan to pdf"],
  "rotate-pdf": ["turn pages", "fix sideways pages"],
  "crop-pdf": ["trim pages", "remove margins"],
  "add-watermark": ["stamp pdf", "add draft stamp"],
  "add-page-numbers": ["number pages", "bates numbering"],
  "compare-pdf": ["compare documents", "find differences", "text diff"],
  "repair-pdf": ["fix broken pdf", "fix damaged pdf"],
  "private-recipes": ["recipe", "batch processing", "automate pdf", "workflow"],
};

function normalizeSearch(value: string) {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\bpdfs\b/g, "pdf")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Local registry search. Queries never enter a URL, request, or storage. */
export function searchTools(
  query: string,
  candidates: readonly ToolDefinition[] = toolsInDisplayOrder,
): ToolDefinition[] {
  const normalized = normalizeSearch(query);
  if (!normalized) return [...candidates];

  const entries = candidates.map((tool) => {
    const names = [
      tool.title,
      tool.slug,
      ...(toolSearchAliases[tool.slug] ?? []),
    ].map(normalizeSearch);
    return { tool, names };
  });
  // An exact task wins over incidental description matches, including the
  // reverse conversion (Word to PDF versus PDF to Word).
  const exact = entries.filter(({ names }) => names.includes(normalized));
  if (exact.length) return exact.map(({ tool }) => tool);

  const terms = normalized.split(/\s+/);
  return entries
    .filter(({ tool, names }) => {
      const text = normalizeSearch(
        `${names.join(" ")} ${tool.slug} ${tool.category} ${tool.shortDescription} ${tool.description}`,
      );
      return terms.every((term) => text.includes(term));
    })
    .map(({ tool }) => tool);
}
