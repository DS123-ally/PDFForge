import { blocksToPdf } from "@/lib/convert/text-pdf";
import type { LayoutOptions, OfficeKind } from "./office-layout";
import {
  readCsv,
  readMarkdown,
  readPptx,
  readXlsx,
} from "@/lib/convert/read-source";

export const sourceKinds = ["docx", "xlsx", "pptx", "markdown", "csv"] as const;

export type SourceKind = (typeof sourceKinds)[number];

export const sourceFidelity: Record<
  SourceKind,
  { detail: string; label: string }
> = {
  csv: {
    label: "Table fidelity",
    detail:
      "Rows and columns become a PDF table. The first row is the header. Columns split on commas. A CSV file has no fonts, charts, or formulas.",
  },
  docx: {
    label: "Page fidelity",
    detail:
      "Export printable pages with selectable text, images, tables, headers and footers. Missing fonts or differences from Word can affect line wraps and page breaks.",
  },
  markdown: {
    label: "Text fidelity",
    detail:
      "Headings, paragraphs, lists, and simple pipe tables become PDF text. Images are skipped. Raw HTML is reduced to its text.",
  },
  pptx: {
    label: "Slide layout",
    detail:
      "Keep slide sizes, positioned text, backgrounds, pictures, shapes and supported charts. Animations and video do not play in a static PDF.",
  },
  xlsx: {
    label: "Workbook print layout",
    detail:
      "Export the workbook as printed, including cell styles, number formats, embedded pictures, supported charts and print headers and footers. Print areas and hidden sheets affect what appears.",
  },
};

const toolKinds = {
  "csv-to-pdf": "csv",
  "excel-to-pdf": "xlsx",
  "markdown-to-pdf": "markdown",
  "powerpoint-to-pdf": "pptx",
  "word-to-pdf": "docx",
} as const satisfies Record<string, SourceKind>;

export type SourcePdfTool = keyof typeof toolKinds;

export function sourceKindForTool(slug: string): SourceKind | null {
  if (slug in toolKinds) {
    return toolKinds[slug as SourcePdfTool];
  }

  return null;
}

export function isOfficeKind(kind: SourceKind): kind is OfficeKind {
  return kind === "docx" || kind === "pptx" || kind === "xlsx";
}

export const lightweightFidelity = {
  docx: {
    label: "Browser page preview",
    detail:
      "Draw pages with pictures and selectable text. Complex drawings, fields, fonts and page breaks can differ.",
  },
  pptx: {
    label: "Slide text only",
    detail:
      "Export just the slide text in reading order. Pictures, shapes, formatting and slide positions are omitted.",
  },
  xlsx: {
    label: "Cell values only",
    detail:
      "Write saved cell values as plain tables. Formatting, charts, pictures and print settings are omitted. Formulas without saved values are blank.",
  },
};

export async function convertSourceToPdf(
  bytes: Uint8Array,
  kind: SourceKind,
  options: LayoutOptions & { mode?: "layout" | "lightweight" } = {},
) {
  if (isOfficeKind(kind) && options.mode !== "lightweight") {
    const { renderOfficeLayout } = await import("./office-layout");
    return {
      ...(await renderOfficeLayout(bytes, kind, options)),
      fidelity: sourceFidelity[kind],
    };
  }
  if (kind === "docx") {
    const { renderDocxLayoutToPdf } = await import("./docx-layout-pdf");
    return {
      ...(await renderDocxLayoutToPdf(
        bytes,
        options.onProgress,
        options.signal,
      )),
      fidelity: lightweightFidelity.docx,
    };
  }
  const parsed =
    kind === "xlsx"
      ? await readXlsx(bytes)
      : kind === "pptx"
        ? await readPptx(bytes)
        : kind === "markdown"
          ? readMarkdown(new TextDecoder().decode(bytes))
          : readCsv(new TextDecoder().decode(bytes));
  const pdf = await blocksToPdf(parsed.blocks);

  return {
    ...pdf,
    fidelity: isOfficeKind(kind)
      ? lightweightFidelity[kind]
      : sourceFidelity[kind],
    warnings: parsed.warnings,
  };
}
