import type { PDFDocumentProxy } from "pdfjs-dist";
import { throwIfAborted, yieldToBrowser } from "@/lib/performance/job-queue";
import {
  alignComparisonPages,
  type ComparisonPagePair,
} from "./align-comparison-pages";
import { readComparisonThumbnail } from "./comparison-thumbnail";
import {
  alignedScanPairs,
  pageMatchChoices,
  prepareScanAlignment,
  type AlignmentSection,
  type PageCorrection,
} from "./scan-page-alignment";

export const comparisonLimits = {
  maxPages: 200,
  maxCharacters: 2_000_000,
  maxTokensPerPage: 2_000,
  maxDiffCells: 500_000,
} as const;

export type TextDiffPart = {
  kind: "same" | "added" | "removed";
  text: string;
};

export type ComparedPage = ComparisonPagePair & {
  status:
    "text-unchanged" | "text-changed" | "added" | "removed" | "not-checked";
  dimensionsChanged: boolean;
  diff: TextDiffPart[];
  limited: boolean;
};

export type PdfComparison = {
  leftPageCount: number;
  rightPageCount: number;
  pages: ComparedPage[];
  corrections: PageCorrection[];
  alignment: AlignmentSection[];
  content: { left: PageContent[]; right: PageContent[] };
};

export class PdfComparisonError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfComparisonError";
  }
}

/** Text equality is deliberately scoped to extracted text, never visual identity. */
export async function comparePdfDocuments(
  left: PDFDocumentProxy,
  right: PDFDocumentProxy,
  options: {
    signal?: AbortSignal;
    onProgress?: (
      completed: number,
      total: number,
      phase: "reading" | "thumbnails" | "comparing",
    ) => void;
  } = {},
): Promise<PdfComparison> {
  const total = Math.max(left.numPages, right.numPages);
  if (total > comparisonLimits.maxPages) {
    throw new PdfComparisonError(
      "Compare supports up to 200 pages per PDF. Split larger documents first.",
    );
  }
  let characters = 0;
  const leftPages: PageContent[] = [];
  const rightPages: PageContent[] = [];
  async function collect(
    document: PDFDocumentProxy,
    number: number,
    into: PageContent[],
  ) {
    if (number > document.numPages) return;
    throwIfAborted(options.signal);
    const page = await readPage(document, number);
    throwIfAborted(options.signal);
    characters += page.text.length;
    if (characters > comparisonLimits.maxCharacters) {
      throw new PdfComparisonError(
        "These documents contain too much text for a local comparison. Split them into smaller PDFs.",
      );
    }
    into.push(page);
  }
  for (let n = 1; n <= total; n++) {
    await collect(left, n, leftPages);
    await collect(right, n, rightPages);
    options.onProgress?.(
      leftPages.length + rightPages.length,
      left.numPages + right.numPages,
      "reading",
    );
    await yieldToBrowser(options.signal);
  }

  const textPairs = await alignComparisonPages(
    leftPages,
    rightPages,
    options.signal,
  );
  const alignment = await prepareScanAlignment(
    textPairs,
    leftPages,
    rightPages,
    (side, number) =>
      readComparisonThumbnail(
        side === "leftPageNumber" ? left : right,
        number,
        options.signal,
      ),
    options.signal,
    (completed, count) => options.onProgress?.(completed, count, "thumbnails"),
  );
  const pairs = alignedScanPairs(alignment, []);
  const content = { left: leftPages, right: rightPages };
  const pages: ComparedPage[] = [];
  for (const pair of pairs) {
    throwIfAborted(options.signal);
    pages.push(comparePair(pair, content));
    options.onProgress?.(pages.length, pairs.length, "comparing");
    await yieldToBrowser(options.signal);
  }
  throwIfAborted(options.signal);
  return {
    leftPageCount: left.numPages,
    rightPageCount: right.numPages,
    pages,
    content,
    alignment,
    corrections: [],
  };
}

function comparePair(
  pair: ComparisonPagePair,
  content: PdfComparison["content"],
): ComparedPage {
  const a =
    pair.leftPageNumber === null ? null : content.left[pair.leftPageNumber - 1];
  const b =
    pair.rightPageNumber === null
      ? null
      : content.right[pair.rightPageNumber - 1];
  const status: ComparedPage["status"] = !a
    ? "added"
    : !b
      ? "removed"
      : !a.text || !b.text
        ? "not-checked"
        : a.text === b.text
          ? "text-unchanged"
          : "text-changed";
  const { parts, limited } =
    status === "not-checked"
      ? { parts: [], limited: false }
      : diffPageText(a?.text ?? "", b?.text ?? "");
  return {
    ...pair,
    status,
    dimensionsChanged: Boolean(
      a &&
      b &&
      (Math.abs(a.width - b.width) > 0.1 ||
        Math.abs(a.height - b.height) > 0.1),
    ),
    diff: parts,
    limited,
  };
}

function withCorrections(
  result: PdfComparison,
  corrections: PageCorrection[],
): PdfComparison {
  const key = (p: PageCorrection) =>
    (p.leftPageNumber ?? 0) * (result.rightPageCount + 1) +
    (p.rightPageNumber ?? 0);
  const previous = new Map(result.pages.map((page) => [key(page), page]));
  const pages = alignedScanPairs(result.alignment, corrections).map((pair) => {
    const cached = previous.get(key(pair));
    return cached
      ? { ...cached, matchedBy: pair.matchedBy }
      : comparePair(pair, result.content);
  });
  return { ...result, pages, corrections };
}

export function correctComparisonMatch(
  result: PdfComparison,
  page: ComparedPage,
  target: number | null,
) {
  const choices = pageMatchChoices(result.alignment, result.corrections, page);
  if (
    !choices ||
    (target !== null &&
      (!Number.isInteger(target) ||
        target < choices.first ||
        target > choices.last))
  ) {
    throw new PdfComparisonError(
      "Choose a page between the surrounding confirmed matches.",
    );
  }
  const { side, other, source } = choices;
  const corrections = result.corrections.filter(
    (pair) =>
      pair[side] !== source && (target === null || pair[other] !== target),
  );
  corrections.push(
    side === "leftPageNumber"
      ? { leftPageNumber: source, rightPageNumber: target }
      : { leftPageNumber: target, rightPageNumber: source },
  );
  return withCorrections(result, corrections);
}

export function resetComparisonMatches(result: PdfComparison) {
  return withCorrections(result, []);
}

type PageContent = { text: string; width: number; height: number };

async function readPage(
  document: PDFDocumentProxy,
  pageNumber: number,
): Promise<PageContent> {
  const page = await document.getPage(pageNumber);
  try {
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const text = content.items
      .map((item) =>
        "str" in item ? `${item.str}${item.hasEOL ? "\n" : " "}` : "",
      )
      .join("")
      .replace(/\s+/g, " ")
      .trim();
    return { text, width: viewport.width, height: viewport.height };
  } finally {
    page.cleanup();
  }
}

/** Bounded word LCS; unusually large pages use an explicit coarse diff. */
export function diffPageText(
  left: string,
  right: string,
): { parts: TextDiffPart[]; limited: boolean } {
  if (left === right)
    return {
      parts: left ? [{ kind: "same", text: left }] : [],
      limited: false,
    };
  const a = left.match(/\S+\s*/g) ?? [];
  const b = right.match(/\S+\s*/g) ?? [];
  if (
    a.length > comparisonLimits.maxTokensPerPage ||
    b.length > comparisonLimits.maxTokensPerPage ||
    a.length * b.length > comparisonLimits.maxDiffCells
  ) {
    return {
      parts: [
        ...(left ? [{ kind: "removed" as const, text: left }] : []),
        ...(right ? [{ kind: "added" as const, text: right }] : []),
      ],
      limited: true,
    };
  }
  const columns = b.length + 1;
  const matrix = new Uint16Array((a.length + 1) * columns);
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      matrix[i * columns + j] =
        a[i].trim() === b[j].trim()
          ? matrix[(i + 1) * columns + j + 1] + 1
          : Math.max(
              matrix[(i + 1) * columns + j],
              matrix[i * columns + j + 1],
            );
    }
  }
  const parts: TextDiffPart[] = [];
  function append(kind: TextDiffPart["kind"], text: string) {
    const last = parts.at(-1);
    if (last?.kind === kind) last.text += text;
    else parts.push({ kind, text });
  }
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i].trim() === b[j].trim()) {
      append("same", b[j]);
      i += 1;
      j += 1;
    } else if (
      i < a.length &&
      (j === b.length ||
        matrix[(i + 1) * columns + j] >= matrix[i * columns + j + 1])
    ) {
      append("removed", a[i]);
      i += 1;
    } else {
      append("added", b[j]);
      j += 1;
    }
  }
  return { parts, limited: false };
}
