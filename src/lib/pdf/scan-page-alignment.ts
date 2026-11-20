import { throwIfAborted, yieldToBrowser } from "@/lib/performance/job-queue";
import {
  needsVisualMatch,
  pairPageRange,
  type ComparisonPagePair,
  type PageMatch,
} from "./align-comparison-pages";
import {
  thumbnailSimilarity,
  type ScanThumbnail,
} from "./comparison-thumbnail";

type ScanRange = {
  start: PageMatch;
  end: PageMatch;
  scores: Uint8Array;
};
export type AlignmentSection = ComparisonPagePair | ScanRange;
export type PageCorrection = Pick<
  ComparisonPagePair,
  "leftPageNumber" | "rightPageNumber"
>;
type PageSide = keyof PageMatch;

const minimumSimilarity = 65;
const clearSimilarity = 90;
const separation = 6;

/** Text anchors stay fixed. Only gaps containing a scan need thumbnails on
 * either side, including the matching page from an OCR or text-based PDF. */
export async function prepareScanAlignment(
  pairs: readonly ComparisonPagePair[],
  left: readonly { text: string }[],
  right: readonly { text: string }[],
  read: (side: PageSide, number: number) => Promise<ScanThumbnail | null>,
  signal?: AbortSignal,
  onProgress?: (completed: number, total: number) => void,
): Promise<AlignmentSection[]> {
  const sections: AlignmentSection[] = [];
  const leftScans = left.map((page, i) => needsVisualMatch(page.text, i + 1));
  const rightScans = right.map((page, i) => needsVisualMatch(page.text, i + 1));
  let start: PageMatch = { leftPageNumber: 0, rightPageNumber: 0 };
  let firstRow = 0;
  let total = 0;
  for (let i = 0; i <= pairs.length; i++) {
    const anchor = pairs[i];
    if (
      anchor &&
      anchor.matchedBy !== "text" &&
      anchor.matchedBy !== "body-text"
    )
      continue;
    const end = {
      leftPageNumber: anchor?.leftPageNumber ?? left.length + 1,
      rightPageNumber: anchor?.rightPageNumber ?? right.length + 1,
    };
    const a = leftScans.slice(start.leftPageNumber, end.leftPageNumber - 1);
    const b = rightScans.slice(start.rightPageNumber, end.rightPageNumber - 1);
    if (a.length && b.length && (a.includes(true) || b.includes(true))) {
      sections.push({
        start,
        end,
        scores: new Uint8Array(a.length * b.length),
      });
      total += a.length + b.length;
    } else {
      sections.push(...pairs.slice(firstRow, i));
    }
    if (anchor) sections.push(anchor);
    start = end;
    firstRow = i + 1;
  }

  let completed = 0;
  async function readSide(range: ScanRange, side: PageSide) {
    const thumbnails: (ScanThumbnail | null)[] = [];
    for (let n = range.start[side] + 1; n < range.end[side]; n++) {
      throwIfAborted(signal);
      thumbnails.push(await read(side, n));
      onProgress?.(++completed, total);
      await yieldToBrowser(signal);
    }
    return thumbnails;
  }
  if (total) onProgress?.(0, total);
  for (const range of sections) {
    if (!("scores" in range)) continue;
    const a = await readSide(range, "leftPageNumber");
    const b = await readSide(range, "rightPageNumber");
    for (let i = 0; i < a.length; i++) {
      if (i % 8 === 0) await yieldToBrowser(signal);
      const original = a[i];
      if (!original) continue;
      for (let j = 0; j < b.length; j++) {
        const revised = b[j];
        if (
          revised &&
          (leftScans[range.start.leftPageNumber + i] ||
            rightScans[range.start.rightPageNumber + j])
        ) {
          range.scores[i * b.length + j] = thumbnailSimilarity(
            original,
            revised,
          );
        }
      }
    }
  }
  return sections;
}

function contains(range: ScanRange, page: PageCorrection) {
  return (
    (page.leftPageNumber === null ||
      (page.leftPageNumber > range.start.leftPageNumber &&
        page.leftPageNumber < range.end.leftPageNumber)) &&
    (page.rightPageNumber === null ||
      (page.rightPageNumber > range.start.rightPageNumber &&
        page.rightPageNumber < range.end.rightPageNumber))
  );
}

function alignRange(range: ScanRange, corrections: readonly PageCorrection[]) {
  const { start, end, scores } = range;
  const columns = end.rightPageNumber - start.rightPageNumber - 1;
  const score = (l: number, r: number) =>
    scores[
      (l - start.leftPageNumber - 1) * columns + r - start.rightPageNumber - 1
    ];
  const removed = new Set<number>(),
    added = new Set<number>();
  const anchors: PageMatch[] = [];
  for (const { leftPageNumber: l, rightPageNumber: r } of corrections) {
    if (l === null && r !== null) added.add(r);
    else if (r === null && l !== null) removed.add(l);
    else if (l !== null && r !== null)
      anchors.push({ leftPageNumber: l, rightPageNumber: r });
  }
  anchors.sort((a, b) => a.leftPageNumber - b.leftPageNumber);
  const rows: ComparisonPagePair[] = [];
  let previous = start;
  for (const next of [...anchors, end]) {
    const kind = (l: number, r: number): ComparisonPagePair["matchedBy"] => {
      const match = score(l, r);
      if (match < minimumSimilarity) return "order";
      if (match < clearSimilarity) return "possible-thumbnail";
      // A repeated form can produce an excellent score for the wrong copy.
      for (let i = previous.leftPageNumber + 1; i < next.leftPageNumber; i++) {
        if (i !== l && !removed.has(i) && score(i, r) > match - separation)
          return "possible-thumbnail";
      }
      for (
        let j = previous.rightPageNumber + 1;
        j < next.rightPageNumber;
        j++
      ) {
        if (j !== r && !added.has(j) && score(l, j) > match - separation)
          return "possible-thumbnail";
      }
      return "thumbnail";
    };
    const automatic = pairPageRange(
      previous,
      next,
      (l, r) =>
        removed.has(l) || added.has(r)
          ? -Infinity
          : Math.max(0, score(l, r) - minimumSimilarity + 1),
      kind,
    );
    for (const row of automatic) {
      if (
        (row.leftPageNumber !== null && removed.has(row.leftPageNumber)) ||
        (row.rightPageNumber !== null && added.has(row.rightPageNumber))
      )
        row.matchedBy = "manual";
      rows.push(row);
    }
    if (next !== end) rows.push({ ...next, matchedBy: "manual" });
    previous = next;
  }
  return rows;
}

export function alignedScanPairs(
  sections: readonly AlignmentSection[],
  corrections: readonly PageCorrection[],
) {
  return sections.flatMap((section) =>
    "scores" in section
      ? alignRange(
          section,
          corrections.filter((pair) => contains(section, pair)),
        )
      : [section],
  );
}

/** Choices are bounded by verified text and the user's other confirmed pairs. */
export function pageMatchChoices(
  sections: readonly AlignmentSection[],
  corrections: readonly PageCorrection[],
  page: PageCorrection,
) {
  const range = sections.find(
    (s): s is ScanRange => "scores" in s && contains(s, page),
  );
  if (!range) return null;
  const side: PageSide =
    page.leftPageNumber === null ? "rightPageNumber" : "leftPageNumber";
  const other: PageSide =
    side === "leftPageNumber" ? "rightPageNumber" : "leftPageNumber";
  const source = page[side]!;
  let first = range.start[other] + 1,
    last = range.end[other] - 1;
  for (const pair of corrections) {
    const fixed = pair[side],
      target = pair[other];
    if (fixed === null || target === null) continue;
    if (fixed < source) first = Math.max(first, target + 1);
    if (fixed > source) last = Math.min(last, target - 1);
  }
  return { side, other, source, first, last };
}
