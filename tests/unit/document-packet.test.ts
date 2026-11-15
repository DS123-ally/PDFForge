import { PDFDocument, degrees } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { expect, it } from "vitest";
import {
  buildDocumentPacket,
  type PacketOptions,
} from "@/lib/pdf/document-packet";
import { createPdfBytes, toArrayBuffer } from "../fixtures/pdf";

const settings: PacketOptions = {
  title: "Client packet",
  subtitle: "Prepared for review\nNovember 2026",
  prefix: "CASE-",
  startNumber: 7,
  padWidth: 4,
  sections: [
    { id: "a", title: "Agreement" },
    { id: "b", title: "Appendix" },
  ],
};
it("exports a linked packet with continuous labels, preserved page order, and visible form values", async () => {
  const formPdf = await PDFDocument.create();
  const page = formPdf.addPage([400, 600]);
  page.setRotation(degrees(90));
  const field = formPdf.getForm().createTextField("Name");
  field.setText("Client Example");
  field.addToPage(page, { x: 40, y: 60, width: 200, height: 30 });
  const result = await buildDocumentPacket(
    [
      { id: "a", bytes: toArrayBuffer(await formPdf.save()) },
      { id: "b", bytes: toArrayBuffer(await createPdfBytes({ pageCount: 2 })) },
    ],
    settings,
  );
  const task = getDocument({ data: new Uint8Array(result.outputBytes) });
  try {
    const pdf = await task.promise;
    expect(pdf.numPages).toBe(5);
    const outline = await pdf.getOutline();
    expect(outline!.map((x) => x.title)).toEqual([
      "Client packet",
      "Contents",
      "Agreement",
      "Appendix",
    ]);
    for (const [i, expected] of [0, 1, 2, 3].entries()) {
      expect(
        await pdf.getPageIndex(
          (outline![i].dest as { num: number; gen: number }[])[0],
        ),
      ).toBe(expected);
    }
    const toc = await pdf.getPage(2);
    const links = await toc.getAnnotations();
    expect(
      await Promise.all(links.map((link) => pdf.getPageIndex(link.dest[0]))),
    ).toEqual([2, 3]);
    for (let pageNumber = 1; pageNumber <= 5; pageNumber++) {
      const current = await pdf.getPage(pageNumber);
      const text = (await current.getTextContent()).items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ");
      expect(text).toContain("CASE-" + String(6 + pageNumber).padStart(4, "0"));
      if (pageNumber === 3) {
        expect(text).toContain("Client Example");
        expect(current.rotate).toBe(90);
      }
    }
    expect(
      (await toc.getTextContent()).items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" "),
    ).toContain("Pages 4–5");
  } finally {
    await task.destroy();
  }
});
it("paginates long contents and resolves every section link to its actual page", async () => {
  const bytes = toArrayBuffer(await createPdfBytes({ pageCount: 1 }));
  const files = Array.from({ length: 35 }, (_, i) => ({
    id: String(i),
    bytes,
  }));
  const sections = files.map((file, i) => ({
    id: file.id,
    title: "Document " + i + " " + "long section title ".repeat(4),
  }));
  const result = await buildDocumentPacket(files, { ...settings, sections });
  const task = getDocument({ data: new Uint8Array(result.outputBytes) });
  try {
    const pdf = await task.promise;
    const outline = (await pdf.getOutline())!;
    const contentsPages = pdf.numPages - files.length - 1;
    expect(contentsPages).toBeGreaterThan(1);
    let section = 0;
    for (let pageNumber = 2; pageNumber <= contentsPages + 1; pageNumber++) {
      const links = await (await pdf.getPage(pageNumber)).getAnnotations();
      for (const link of links) {
        expect(await pdf.getPageIndex(link.dest[0])).toBe(
          contentsPages + 1 + section,
        );
        expect(
          await pdf.getPageIndex(
            (outline[section + 2].dest as { num: number; gen: number }[])[0],
          ),
        ).toBe(contentsPages + 1 + section);
        section++;
      }
    }
    expect(section).toBe(files.length);
  } finally {
    await task.destroy();
  }
});
