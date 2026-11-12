import { PDFDocument, PDFHexString, PDFName } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import {
  moveBookmark,
  readBookmarks,
  writeBookmarks,
} from "@/lib/pdf/bookmarks";
const blob = (bytes: Uint8Array) => new Blob([new Uint8Array(bytes)]);

describe("PDF bookmarks", () => {
  it("edits an existing outline and preserves its precise destination when moving the subtree", async () => {
    const pdf = await PDFDocument.create();
    const first = pdf.addPage();
    pdf.addPage();
    const root = pdf.context.obj({ Type: "Outlines" });
    const rootRef = pdf.context.register(root);
    const item = pdf.context.obj({
      Title: PDFHexString.fromText("Introduction"),
      Parent: rootRef,
      Dest: [first.ref, "XYZ", 15, 225, 2],
    });
    const itemRef = pdf.context.register(item);
    root.set(PDFName.of("First"), itemRef);
    root.set(PDFName.of("Last"), itemRef);
    pdf.catalog.set(PDFName.of("Outlines"), rootRef);
    const source = blob(await pdf.save());
    const { rows } = await readBookmarks(source);
    expect(rows[0]).toMatchObject({ title: "Introduction", page: 1, depth: 0 });
    rows[0].title = "Préface";
    rows.push(
      { id: "new-a", title: "Details", page: 2, depth: 0 },
      { id: "new-b", title: "Cover", page: 1, depth: 0 },
    );
    const nested = moveBookmark(rows, 1, "indent");
    const reordered = moveBookmark(nested, 0, "down");
    expect(moveBookmark(reordered, 2, "outdent").map((x) => x.depth)).toEqual([
      0, 0, 0,
    ]);
    const saved = await writeBookmarks(source, reordered);
    const task = getDocument({ data: new Uint8Array(saved) });
    try {
      const doc = await task.promise;
      const outline = await doc.getOutline();
      expect(doc.numPages).toBe(2);
      expect(outline?.map((x) => x.title)).toEqual(["Cover", "Préface"]);
      expect(outline?.[1].dest).toEqual([
        expect.anything(),
        { name: "XYZ" },
        15,
        225,
        2,
      ]);
      const child = outline![1].items[0];
      expect(child.title).toBe("Details");
      expect(
        await doc.getPageIndex(
          (child.dest as Array<{ num: number; gen: number }>)[0],
        ),
      ).toBe(1);
    } finally {
      await task.destroy();
    }
  });
  it("creates the first bookmark in an empty outline", async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage();
    const source = blob(await pdf.save());
    expect((await readBookmarks(source)).rows).toEqual([]);
    const output = await writeBookmarks(source, [
      { id: "new", depth: 0, page: 1, title: "Start" },
    ]);
    expect((await readBookmarks(blob(output))).rows[0]).toMatchObject({
      title: "Start",
      page: 1,
      depth: 0,
    });
  });
});
