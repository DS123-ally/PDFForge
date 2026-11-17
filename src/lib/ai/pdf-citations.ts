type CitationDocument = {
  id: string;
  name: string;
  pages: ReadonlyArray<{ pageNumber: number }>;
};

export type PdfAnswerPart =
  | { type: "text"; text: string }
  | { type: "citation"; text: string; documentId: string; pageNumber: number };

/** Keep source labels unambiguous when different uploads have the same filename. */
export function availablePdfName(name: string, usedNames: ReadonlySet<string>) {
  const stem = name.replace(/\.pdf$/i, "");
  const extension = name.slice(stem.length);
  let candidate = name;
  let suffix = 2;
  while (usedNames.has(candidate))
    candidate = `${stem} (${suffix++})${extension}`;
  return candidate;
}

/** Only uploaded, known pages can become interactive references. */
export function parsePdfCitations(
  text: string,
  documents: readonly CitationDocument[],
): PdfAnswerPart[] {
  if (!documents.length) return [{ type: "text", text }];
  const names = documents
    .map(({ name }) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .sort((a, b) => b.length - a.length);
  const pattern = new RegExp(
    `\\[(${names.join("|")}),\\s*[Pp]age\\s+(\\d+)\\]`,
    "g",
  );
  const parts: PdfAnswerPart[] = [];
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    const source = documents.find(({ name }) => name === match[1]);
    const pageNumber = Number(match[2]);
    if (
      !source ||
      !Number.isSafeInteger(pageNumber) ||
      !source.pages.some((page) => page.pageNumber === pageNumber)
    )
      continue;
    if (match.index > cursor)
      parts.push({ type: "text", text: text.slice(cursor, match.index) });
    parts.push({
      type: "citation",
      text: match[0],
      documentId: source.id,
      pageNumber,
    });
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length)
    parts.push({ type: "text", text: text.slice(cursor) });
  return parts;
}
