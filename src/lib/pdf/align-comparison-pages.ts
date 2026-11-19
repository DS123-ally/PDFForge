import { throwIfAborted, yieldToBrowser } from "@/lib/performance/job-queue";

export type ComparisonPagePair = {
  leftPageNumber: number | null;
  rightPageNumber: number | null;
  matchedBy: "text" | "body-text" | "order" | null;
};

type Signature = { textId: number; bodyId: number; features: Set<string> };
const fullTextMatch = 100;
const bodyTextMatch = 95;
const maxPartialMatch = 80;
const minimumOverlap = 0.6;

function withoutEdgePageLabels(text: string) {
  return text
    .replace(
      /\bpage\s+\d+(?:\s*(?:of|\/)\s*\d+)?\b/gi,
      (label, offset: number) =>
        offset === 0 || offset + label.length === text.length ? "" : label,
    )
    .trim();
}

function textFeatures(text: string) {
  const words = text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const features = new Set<string>();
  const window = words.length <= 96 ? words.length : 32;
  const starts =
    words.length <= 96
      ? [0]
      : [0, Math.floor((words.length - window) / 2), words.length - window];
  for (const start of starts) {
    for (let i = start; i < start + window; i++) {
      features.add(words[i]);
      if (i > start) features.add(words[i - 1] + " " + words[i]);
    }
  }
  return features;
}

function matchStrength(
  a: Signature,
  b: Signature,
  frequency: Map<string, number>,
) {
  if (a.textId !== 0 && a.textId === b.textId) return fullTextMatch;
  if (a.bodyId !== 0 && a.bodyId === b.bodyId) return bodyTextMatch;
  const [small, large] =
    a.features.size <= b.features.size
      ? [a.features, b.features]
      : [b.features, a.features];
  const combined = small.size + large.size;
  if (small.size < 3 || 2 * small.size < minimumOverlap * combined) return 0;
  let shared = 0;
  let distinctive = false;
  for (const term of small) {
    if (!large.has(term)) continue;
    shared++;
    if (frequency.get(term) === 2) distinctive = true;
  }
  const similarity = (2 * shared) / combined;
  return distinctive && shared >= 3 && similarity >= minimumOverlap
    ? Math.round(maxPartialMatch * similarity)
    : 0;
}

export async function alignComparisonPages(
  left: readonly { text: string }[],
  right: readonly { text: string }[],
  signal?: AbortSignal,
): Promise<ComparisonPagePair[]> {
  const textIds = new Map<string, number>();
  const frequency = new Map<string, number>();
  function idFor(text: string) {
    if (!text) return 0;
    const id = textIds.get(text) ?? textIds.size + 1;
    textIds.set(text, id);
    return id;
  }
  function signature({ text }: { text: string }): Signature {
    const body = withoutEdgePageLabels(text);
    const features = textFeatures(body);
    for (const term of features)
      frequency.set(term, (frequency.get(term) ?? 0) + 1);
    return {
      textId: idFor(text),
      bodyId: features.size ? idFor(body) : 0,
      features,
    };
  }

  throwIfAborted(signal);
  const a = left.map(signature);
  const b = right.map(signature);
  const columns = b.length + 1;
  const scores = new Uint32Array((a.length + 1) * columns);
  const strengths = new Uint8Array(scores.length);
  const textWeight = Math.min(a.length, b.length) + 1;
  for (let i = a.length - 1; i >= 0; i--) {
    if (i % 8 === 0) await yieldToBrowser(signal);
    for (let j = b.length - 1; j >= 0; j--) {
      const index = i * columns + j;
      strengths[index] = matchStrength(a[i], b[j], frequency);
      scores[index] = Math.max(
        scores[index + columns + 1] + strengths[index] * textWeight + 1,
        scores[index + columns],
        scores[index + 1],
      );
    }
  }

  const pairs: ComparisonPagePair[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const index = i * columns + j;
    if (
      i < a.length &&
      j < b.length &&
      scores[index] ===
        scores[index + columns + 1] + strengths[index] * textWeight + 1
    ) {
      pairs.push({
        leftPageNumber: ++i,
        rightPageNumber: ++j,
        matchedBy:
          strengths[index] === bodyTextMatch
            ? "body-text"
            : strengths[index]
              ? "text"
              : "order",
      });
    } else if (
      j === b.length ||
      (i < a.length && scores[index + columns] >= scores[index + 1])
    ) {
      pairs.push({
        leftPageNumber: ++i,
        rightPageNumber: null,
        matchedBy: null,
      });
    } else {
      pairs.push({
        leftPageNumber: null,
        rightPageNumber: ++j,
        matchedBy: null,
      });
    }
  }
  return pairs;
}
