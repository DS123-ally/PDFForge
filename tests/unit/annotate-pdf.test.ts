import { degrees, PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import {
  annotatePdf,
  annotationPageGeometry,
  normalizeAnnotationRect,
  validateAnnotationImage,
  type PdfAnnotation,
} from "@/lib/pdf/annotate-pdf";
import {
  createEncryptedPdfBytes,
  createPngBytes,
  createTextPdfBytes,
} from "../fixtures/pdf";

const text: PdfAnnotation = {
  id: "text",
  kind: "text",
  page: 1,
  rect: { left: 10, top: 25, width: 70, height: 25 },
  text: "Reviewed by Dinesh",
  color: "#172554",
  fontSize: 18,
};

describe("local PDF annotations", () => {
  it("exports text, highlights and a visual signature while keeping pages and source metadata", async () => {
    const source = await createTextPdfBytes("Original remains selectable");
    const result = await annotatePdf(
      source,
      [
        text,
        {
          id: "highlight",
          page: 1,
          kind: "highlight",
          rect: { left: 8, top: 10, width: 80, height: 8 },
          color: "#fde047",
          opacity: 0.3,
        },
        {
          id: "signature",
          page: 1,
          kind: "signature",
          rect: { left: 50, top: 75, width: 30, height: 15 },
          bytes: createPngBytes(),
          mimeType: "image/png",
          preview: "",
        },
      ],
      { sourceName: "contract.pdf" },
    );
    const output = await PDFDocument.load(result.bytes);
    expect(output.getPageCount()).toBe(1);
    expect(output.getTitle()).toBe("Sample title");
    expect(result.filename).toBe("contract-annotated.pdf");
    expect(result.overlayCount).toBe(3);
    expect(result.bytes).not.toEqual(source);
    expect(output.getPage(0).node.Resources()?.toString()).toContain(
      "/XObject",
    );
  });

  it.each([0, 90, 180, 270])(
    "positions overlays in the visible rotated CropBox at %s degrees",
    async (rotation) => {
      const source = await PDFDocument.create();
      const page = source.addPage([400, 600]);
      page.setCropBox(20, 30, 300, 500);
      page.setRotation(degrees(rotation));
      const geometry = annotationPageGeometry(page);
      expect(geometry.width).toBe(rotation % 180 ? 500 : 300);
      expect(geometry.height).toBe(rotation % 180 ? 300 : 500);
      const [a, b, c, d] = geometry.transform;
      expect(a * d - b * c).toBe(1);
      const result = await annotatePdf(await source.save(), [text]);
      const output = await PDFDocument.load(result.bytes);
      expect(output.getPage(0).getRotation().angle).toBe(rotation);
      expect(output.getPage(0).getCropBox()).toEqual({
        x: 20,
        y: 30,
        width: 300,
        height: 500,
      });
    },
  );

  it("bounds placement and rejects invalid pages, text and boxes", async () => {
    expect(
      normalizeAnnotationRect({ left: 90, top: 90, width: 80, height: 80 }),
    ).toEqual({ left: 90, top: 90, width: 10, height: 10 });
    const source = await createTextPdfBytes();
    await expect(annotatePdf(source, [{ ...text, page: 2 }])).rejects.toThrow(
      /existing page/,
    );
    await expect(
      annotatePdf(source, [
        { ...text, rect: { ...text.rect, left: Number.NaN } },
      ]),
    ).rejects.toThrow(/inside the page/);
    await expect(
      annotatePdf(source, [{ ...text, text: "हस्ताक्षर" }]),
    ).rejects.toThrow(/other scripts/);
    await expect(annotatePdf(source, [])).rejects.toThrow(/1 and 200/);
  });

  it("blocks encrypted files and honours cancellation", async () => {
    await expect(
      annotatePdf(await createEncryptedPdfBytes(), [text]),
    ).rejects.toThrow(/Unlock/);
    const controller = new AbortController();
    controller.abort();
    await expect(
      annotatePdf(await createTextPdfBytes(), [text], {
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
  });

  it("checks image dimensions before decoding oversized image data", () => {
    const png = createPngBytes();
    expect(validateAnnotationImage(png, "image/png")).toEqual({
      width: 16,
      height: 12,
    });
    const huge = png.slice();
    const view = new DataView(huge.buffer, huge.byteOffset, huge.byteLength);
    view.setUint32(16, 100_000);
    view.setUint32(20, 100_000);
    expect(() => validateAnnotationImage(huge, "image/png")).toThrow(
      /16 megapixels/,
    );
    expect(() =>
      validateAnnotationImage(new Uint8Array([1, 2, 3]), "image/jpeg"),
    ).toThrow(/valid PNG or JPEG/);
  });
});
