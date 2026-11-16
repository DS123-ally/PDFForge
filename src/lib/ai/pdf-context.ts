export type PdfPageText = {
  fileName: string;
  pageNumber: number;
  text: string;
};

const STOP_WORDS = new Set([
  "about",
  "after",
  "also",
  "from",
  "have",
  "into",
  "that",
  "their",
  "them",
  "there",
  "these",
  "this",
  "what",
  "when",
  "where",
  "which",
  "with",
  "would",
  "your",
  "summarize",
  "summary",
  "please",
]);

export function splitExtractedPages(
  fileName: string,
  extracted: string,
): PdfPageText[] {
  return extracted
    .split(/(?=^Page \d+\n)/m)
    .map((part) => {
      const match = /^Page (\d+)\n([\s\S]*)$/.exec(part.trim());
      return match
        ? { fileName, pageNumber: Number(match[1]), text: match[2].trim() }
        : null;
    })
    .filter((page): page is PdfPageText => Boolean(page?.text));
}

export function selectPdfContext(pages: PdfPageText[], question: string) {
  const terms = [
    ...new Set(
      (question.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []).filter(
        (term) => !STOP_WORDS.has(term),
      ),
    ),
  ];
  const ranked = pages
    .map((page, index) => {
      const text = page.text.toLowerCase();
      const score = terms.reduce(
        (sum, term) => sum + Math.min(4, text.split(term).length - 1),
        0,
      );
      return { page, index, score };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index);

  // Keep at least one relevant page from each PDF before filling remaining slots.
  const seenFiles = new Set<string>();
  const firstPerFile = ranked.filter(({ page }) => {
    if (seenFiles.has(page.fileName)) return false;
    seenFiles.add(page.fileName);
    return true;
  });
  const candidates = [
    ...firstPerFile,
    ...ranked.filter(
      ({ page, index }) =>
        !firstPerFile.some(
          (entry) =>
            entry.index === index && entry.page.fileName === page.fileName,
        ),
    ),
  ];

  const selected: PdfPageText[] = [];
  let length = 0;
  for (const { page } of candidates) {
    if (selected.length >= 16 || length >= 40_000) break;
    const remaining = 40_000 - length;
    const excerptLength = Math.min(4_000, remaining);
    const lower = page.text.toLowerCase();
    const firstMatch = terms
      .map((term) => lower.indexOf(term))
      .filter((position) => position >= 0)
      .sort((a, b) => a - b)[0];
    const start =
      firstMatch === undefined
        ? 0
        : Math.min(
            Math.max(0, firstMatch - 500),
            Math.max(0, page.text.length - excerptLength),
          );
    const text = page.text.slice(start, start + excerptLength);
    if (!text) continue;
    selected.push({ ...page, text });
    length += text.length;
  }
  return selected
    .map((page) => `[${page.fileName}, page ${page.pageNumber}]\n${page.text}`)
    .join("\n\n");
}
