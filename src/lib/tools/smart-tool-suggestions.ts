import type { AcceptedFileType } from "@/lib/files/validate-file";
import { formatFileSize } from "@/lib/files/format-file-size";

export const smartAcceptedTypes = [
  "pdf",
  "image",
  "docx",
  "xlsx",
  "pptx",
  "markdown",
  "csv",
] as const satisfies readonly AcceptedFileType[];

type SmartFileType = (typeof smartAcceptedTypes)[number];
export type SmartFileFacts = {
  file: Pick<File, "name" | "type" | "size">;
  pageCount?: number;
  isPasswordProtected?: boolean;
  imageCount?: number;
};

export type ToolSuggestion = { slug: string; reason: string };
export type SmartSuggestionResult = {
  suggestions: ToolSuggestion[];
  message?: string;
};

const officeConverters = {
  docx: "word-to-pdf",
  xlsx: "excel-to-pdf",
  pptx: "powerpoint-to-pdf",
  markdown: "markdown-to-pdf",
  csv: "csv-to-pdf",
} as const;

function fileType(file: SmartFileFacts["file"]): SmartFileType | undefined {
  const name = file.name.toLowerCase();
  if (file.type === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (
    ["image/jpeg", "image/png"].includes(file.type) ||
    /\.(jpe?g|png)$/.test(name)
  )
    return "image";
  if (name.endsWith(".docx")) return "docx";
  if (name.endsWith(".xlsx")) return "xlsx";
  if (name.endsWith(".pptx")) return "pptx";
  if (/\.(md|markdown)$/.test(name)) return "markdown";
  if (name.endsWith(".csv")) return "csv";
  return undefined;
}

/** Suggest compatible tools from validated local file facts; never infer the user's intent. */
export function suggestTools(
  files: readonly SmartFileFacts[],
): SmartSuggestionResult {
  if (!files.length) return { suggestions: [] };

  const types = new Set(files.map(({ file }) => fileType(file)));
  if (types.has(undefined) || types.size !== 1) {
    return {
      suggestions: [],
      message:
        "Select files of one type at a time. Remove other file types from the list to find a compatible tool without leaving files behind.",
    };
  }

  const [kind] = types;
  if (!kind) return { suggestions: [] };

  if (kind === "image") {
    return {
      suggestions: [
        {
          slug: "images-to-pdf",
          reason: `${files.length} image${files.length === 1 ? "" : "s"} selected. Arrange them into a PDF.`,
        },
      ],
    };
  }

  if (kind !== "pdf") {
    if (files.length !== 1) {
      return {
        suggestions: [],
        message:
          "This conversion accepts one document at a time. Keep one file in the selection to continue.",
      };
    }
    return {
      suggestions: [
        {
          slug: officeConverters[kind],
          reason: "Convert this document to a PDF directly in your browser.",
        },
      ],
    };
  }

  if (files.some((file) => file.isPasswordProtected)) {
    if (files.length !== 1) {
      return {
        suggestions: [],
        message:
          "A password-protected PDF was detected. Select that PDF on its own to unlock it with its existing password.",
      };
    }
    return {
      suggestions: [
        {
          slug: "unlock-pdf",
          reason:
            "This PDF is password-protected. Unlock it using the password you already know.",
        },
      ],
    };
  }

  if (files.length > 1) {
    return {
      suggestions: [
        {
          slug: "merge-pdf",
          reason: `${files.length} PDFs selected. Combine them into one document.`,
        },
        {
          slug: "document-packet",
          reason: "Build a combined PDF with a cover, contents, and bookmarks.",
        },
      ],
    };
  }

  const [{ file, pageCount, imageCount }] = files;
  const suggestions: ToolSuggestion[] = [];
  if (
    file.size >= 5 * 1024 * 1024 ||
    (Boolean(imageCount) && file.size >= 2 * 1024 * 1024)
  ) {
    suggestions.push({
      slug: "compress-pdf",
      reason: `This PDF is ${formatFileSize(file.size)}${imageCount ? " and contains embedded images" : ""}. Try reducing its file size.`,
    });
  }
  if (pageCount !== undefined && pageCount > 1) {
    suggestions.push(
      {
        slug: "split-pdf",
        reason: `${pageCount} pages detected. Extract individual pages or ranges.`,
      },
      {
        slug: "organize-pdf",
        reason: "Reorder, rotate, or remove pages from this multi-page PDF.",
      },
    );
  }
  suggestions.push({
    slug: "privacy-inspector",
    reason:
      "Review hidden document information before sharing; no sensitive content is assumed.",
  });
  if (imageCount) {
    suggestions.push({
      slug: "extract-text",
      reason:
        "Embedded images detected. Extract searchable text or use local OCR on pages without selectable text.",
    });
  }
  suggestions.push({
    slug: "password-protect-pdf",
    reason: "If you need to restrict access, lock this PDF with a password.",
  });
  return { suggestions };
}
