import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRef,
  PDFString,
  type PDFDocument,
} from "pdf-lib";
import { loadPdf } from "./load-pdf";
import { savePdf } from "./save-pdf";

export type Bookmark = {
  id: string;
  title: string;
  depth: number;
  page: number | null;
};
export type Move = "up" | "down" | "indent" | "outdent";
const key = PDFName.of;

// The rows follow PDF outline order: each parent immediately precedes its descendants.
export function subtreeEnd(rows: Bookmark[], index: number) {
  let end = index + 1;
  while (end < rows.length && rows[end].depth > rows[index].depth) end++;
  return end;
}

export function moveBookmark(rows: Bookmark[], index: number, move: Move) {
  const depth = rows[index].depth;
  let previous = index - 1;
  while (previous >= 0 && rows[previous].depth > depth) previous--;
  const hasPrevious = previous >= 0 && rows[previous].depth === depth;
  const end = subtreeEnd(rows, index);
  const group = rows.slice(index, end);
  if (move === "indent" && hasPrevious) {
    return [
      ...rows.slice(0, index),
      ...group.map((row) => ({ ...row, depth: row.depth + 1 })),
      ...rows.slice(end),
    ];
  }
  if (move === "up" && hasPrevious) {
    return [
      ...rows.slice(0, previous),
      ...group,
      ...rows.slice(previous, index),
      ...rows.slice(end),
    ];
  }
  if (move === "down" && rows[end]?.depth === depth) {
    const nextEnd = subtreeEnd(rows, end);
    return [
      ...rows.slice(0, index),
      ...rows.slice(end, nextEnd),
      ...group,
      ...rows.slice(nextEnd),
    ];
  }
  if (move === "outdent" && depth > 0) {
    let parentEnd = end;
    while (parentEnd < rows.length && rows[parentEnd].depth >= depth)
      parentEnd++;
    return [
      ...rows.slice(0, index),
      ...rows.slice(end, parentEnd),
      ...group.map((row) => ({ ...row, depth: row.depth - 1 })),
      ...rows.slice(parentEnd),
    ];
  }
  return rows;
}

function inspect(pdf: PDFDocument) {
  const pageNumbers = new Map(
    pdf.getPages().map((page, i) => [page.ref, i + 1]),
  );
  const rows: Bookmark[] = [];
  const originals = new Map<
    string,
    { dict: PDFDict; page: number | null; closed: boolean }
  >();
  const root = pdf.catalog.lookupMaybe(key("Outlines"), PDFDict);
  const first = root?.lookupMaybe(key("First"), PDFDict);
  const stack = first ? [{ dict: first, depth: 0 }] : [];
  const seen = new Set<PDFDict>();
  while (stack.length) {
    const { dict, depth } = stack.pop()!;
    if (seen.has(dict))
      throw new Error("This PDF has a circular bookmark outline.");
    seen.add(dict);
    const id = String(rows.length);
    const title =
      dict.lookupMaybe(key("Title"), PDFString, PDFHexString)?.decodeText() ??
      "";
    const action = dict.lookupMaybe(key("A"), PDFDict);
    const dest =
      dict.lookup(key("Dest")) ??
      (action?.lookup(key("S")) === key("GoTo")
        ? action.lookup(key("D"))
        : undefined);
    const target = dest instanceof PDFArray ? dest.get(0) : undefined;
    const page =
      target instanceof PDFRef ? (pageNumbers.get(target) ?? null) : null;
    rows.push({ id, title, depth, page });
    originals.set(id, {
      dict,
      page,
      closed: (dict.lookupMaybe(key("Count"), PDFNumber)?.asNumber() ?? 0) < 0,
    });
    const next = dict.lookupMaybe(key("Next"), PDFDict);
    const child = dict.lookupMaybe(key("First"), PDFDict);
    if (next) stack.push({ dict: next, depth });
    if (child) stack.push({ dict: child, depth: depth + 1 });
  }
  return { rows, originals, root };
}

export async function readBookmarks(file: Blob) {
  const pdf = await loadPdf(file);
  return { rows: inspect(pdf).rows, pageCount: pdf.getPageCount() };
}

export async function writeBookmarks(file: Blob, rows: Bookmark[]) {
  const pdf = await loadPdf(file);
  applyBookmarks(pdf, rows);
  return savePdf(pdf);
}

export function applyBookmarks(pdf: PDFDocument, rows: Bookmark[]) {
  const { originals, root: oldRoot } = inspect(pdf);
  if (!rows.length) {
    pdf.catalog.delete(key("Outlines"));
    return;
  }
  const root = oldRoot ?? pdf.context.obj({ Type: "Outlines" });
  const refs = new Map(
    pdf.context
      .enumerateIndirectObjects()
      .map(([ref, object]) => [object, ref]),
  );
  const refFor = (dict: PDFDict) =>
    refs.get(dict) ?? pdf.context.register(dict);
  const rootRef = refFor(root);
  pdf.catalog.set(key("Outlines"), rootRef);
  type Branch = {
    dict: PDFDict;
    ref: PDFRef;
    last?: PDFRef;
    visible: number;
    closed: boolean;
    parent?: Branch;
  };
  const top: Branch = { dict: root, ref: rootRef, visible: 0, closed: false };
  const parents = [top];
  const branches = [top];
  for (const row of rows) {
    const parent = parents[row.depth];
    if (!parent || !row.title.trim())
      throw new Error("Each bookmark needs a title and a valid level.");
    const source = originals.get(row.id);
    const dict = source?.dict ?? pdf.context.obj({});
    const ref = refFor(dict);
    for (const field of ["Prev", "Next", "First", "Last", "Count"])
      dict.delete(key(field));
    dict.set(key("Title"), PDFHexString.fromText(row.title));
    if (!source || source.page !== row.page) {
      if (
        row.page === null ||
        !Number.isInteger(row.page) ||
        row.page < 1 ||
        row.page > pdf.getPageCount()
      )
        throw new Error("Choose a page in this PDF.");
      dict.delete(key("A"));
      dict.set(
        key("Dest"),
        pdf.context.obj([pdf.getPage(row.page - 1).ref, "Fit"]),
      );
    }
    dict.set(key("Parent"), parent.ref);
    if (parent.last) {
      dict.set(key("Prev"), parent.last);
      pdf.context.lookup(parent.last, PDFDict).set(key("Next"), ref);
    } else parent.dict.set(key("First"), ref);
    parent.last = ref;
    parent.dict.set(key("Last"), ref);
    const branch: Branch = {
      dict,
      ref,
      visible: 0,
      closed: source?.closed ?? false,
      parent,
    };
    branches.push(branch);
    parents.length = row.depth + 1;
    parents.push(branch);
  }
  for (const branch of branches.reverse()) {
    if (branch.visible)
      branch.dict.set(
        key("Count"),
        PDFNumber.of(branch.closed ? -branch.visible : branch.visible),
      );
    if (branch.parent)
      branch.parent.visible += 1 + (branch.closed ? 0 : branch.visible);
  }
}
