import JSZip from "jszip";
import { PDFDocument, PDFName, PDFNumber } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  inspectImageHeader,
  inspectOfficeArchive,
  inspectPdfResources,
  rememberPreflight,
  assertWorkload,
} from "@/lib/performance/preflight";
import {
  assertOutputBudget,
  boundedRenderScale,
  resourceLimitsFor,
} from "@/lib/performance/resource-limits";
import { createPngBytes } from "../fixtures/pdf";

const limits = resourceLimitsFor(null);
describe("resource preflight", () => {
  it("counts text pages and declared embedded image dimensions", async () => {
    const pdf = await PDFDocument.create();
    const image = await pdf.embedPng(new Uint8Array(createPngBytes()));
    pdf.addPage([300, 400]).drawImage(image);
    pdf.addPage([400, 300]);
    await pdf.save();
    expect(inspectPdfResources(pdf, 500, limits)).toMatchObject({
      pages: 2,
      imageCount: 1,
      largestImagePixels: 192,
      maxPageArea: 120000,
    });
  });

  it("rejects oversized declared images without decoding pixels", async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage();
    pdf.context.register(
      pdf.context.stream(new Uint8Array(), {
        Type: "XObject",
        Subtype: "Image",
        Width: 20000,
        Height: 20000,
      }),
    );
    expect(() => inspectPdfResources(pdf, 100, limits)).toThrow(/megapixel/);
  });

  it("rejects invalid page dimensions and excessive page counts", async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage([0, 10]);
    expect(() => inspectPdfResources(pdf, 100, limits)).toThrow(/page size/);
    pdf
      .getPage(0)
      .node.set(
        PDFName.of("MediaBox"),
        pdf.context.obj([0, 0, PDFNumber.of(Infinity), 10]),
      );
    expect(() => inspectPdfResources(pdf, 100, limits)).toThrow();
    const valid = await PDFDocument.create();
    valid.addPage();
    valid.addPage();
    expect(() =>
      inspectPdfResources(valid, 100, { ...limits, maxPages: 1 }),
    ).toThrow(/1 pages/);
  });

  it("checks a tiny encoded PNG before allocating its huge declared bitmap", () => {
    const header = new Uint8Array(createPngBytes());
    new DataView(header.buffer).setUint32(16, 30000);
    new DataView(header.buffer).setUint32(20, 30000);
    expect(() => inspectImageHeader(header, header.length, limits)).toThrow(
      /megapixels/,
    );
    expect(() => inspectImageHeader(new Uint8Array([1, 2]), 2, limits)).toThrow(
      /readable/,
    );
    expect(
      inspectImageHeader(createPngBytes(), 100, limits).largestImagePixels,
    ).toBe(192);
  });

  it("reads ZIP expansion sizes and refuses forged expansion before inflation", async () => {
    const bytes = await new JSZip()
      .file("word/document.xml", "<document/>")
      .generateAsync({ type: "uint8array" });
    expect(inspectOfficeArchive(bytes, limits).unpackedBytes).toBe(11);
    const directory = bytes.findIndex(
      (value, index) =>
        value === 0x50 &&
        bytes[index + 1] === 0x4b &&
        bytes[index + 2] === 1 &&
        bytes[index + 3] === 2,
    );
    new DataView(bytes.buffer).setUint32(directory + 24, 0x7fffffff, true);
    expect(() => inspectOfficeArchive(bytes, limits)).toThrow(/expands beyond/);
    expect(() => inspectOfficeArchive(new Uint8Array(8), limits)).toThrow(
      /ZIP directory/,
    );
  });

  it("uses bounded rendering and conservative fallback budgets", () => {
    for (const memory of [null, 2, 8]) {
      const profile = resourceLimitsFor(memory);
      const scale = boundedRenderScale(10000, 10000, 2, profile);
      expect(10000 * scale).toBeLessThanOrEqual(profile.canvasEdge);
      expect((10000 * scale) ** 2).toBeLessThanOrEqual(
        profile.canvasPixels + 0.01,
      );
    }
    expect(() => boundedRenderScale(0, 100)).toThrow(/dimensions/);
    expect(resourceLimitsFor(null).workingBytes).toBe(256 * 1024 * 1024);
    expect(() => assertOutputBudget(limits.outputBytes + 1, limits)).toThrow(
      /Split/,
    );
  });

  it("estimates aggregate input, canvas and decoded-image demand before a job", () => {
    const file = new File([new Uint8Array(8)], "synthetic.pdf");
    rememberPreflight(file, {
      kind: "pdf",
      bytes: 8,
      pages: 20,
      maxPageArea: 1000000,
      totalPageArea: 20000000,
      largestImagePixels: 16000000,
      imageCount: 20,
    });
    expect(() => assertWorkload([file], "ocr", resourceLimitsFor(2))).toThrow(
      /Estimated working memory/,
    );
    expect(assertWorkload([file], "pdf", limits).pages).toBe(20);
  });
});
