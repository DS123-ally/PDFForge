import { PDFDocument } from "pdf-lib";
import { getDocument, OPS, Util } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import {
  buildIdCardSheet,
  defaultIdCardSheetOptions,
  validateIdCardSheetOptions,
  type IdCardSheetImage,
  type IdCardSheetOptions,
} from "@/lib/pdf/id-card-sheet";
import { createPngBytes } from "../fixtures/pdf";

const pointsPerMm = 72 / 25.4;
const image = (
  rotation: IdCardSheetImage["rotation"] = 0,
): IdCardSheetImage => ({
  bytes: Uint8Array.from(createPngBytes()), // Actual image is 16 × 12 pixels.
  mimeType: "image/png",
  rotation,
});

async function inspect(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes) });
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const operators = await page.getOperatorList();
    const stack: number[][] = [];
    let matrix = [1, 0, 0, 1, 0, 0];
    const pictures: {
      x: number;
      y: number;
      width: number;
      height: number;
      matrix: number[];
    }[] = [];
    for (const [index, fn] of operators.fnArray.entries()) {
      if (fn === OPS.save) stack.push([...matrix]);
      else if (fn === OPS.restore) matrix = stack.pop()!;
      else if (fn === OPS.transform)
        matrix = Util.transform(matrix, operators.argsArray[index]);
      else if (fn === OPS.paintImageXObject) {
        const points = [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ].map(([x, y]) => [
          matrix[0] * x + matrix[2] * y + matrix[4],
          matrix[1] * x + matrix[3] * y + matrix[5],
        ]);
        const xs = points.map((point) => point[0]);
        const ys = points.map((point) => point[1]);
        pictures.push({
          x: Math.min(...xs) / pointsPerMm,
          y: Math.min(...ys) / pointsPerMm,
          width: (Math.max(...xs) - Math.min(...xs)) / pointsPerMm,
          height: (Math.max(...ys) - Math.min(...ys)) / pointsPerMm,
          matrix: [...matrix],
        });
      }
    }
    const labels = (await page.getTextContent()).items
      .flatMap((item) => ("str" in item ? [item.str] : []))
      .filter(Boolean);
    return { count: pdf.numPages, view: page.view, pictures, labels };
  } finally {
    await task.destroy();
  }
}

describe("ID Card Sheet", () => {
  it("exports a single A4 sheet with complete, aspect-fitted sides and captions", async () => {
    const result = await inspect(
      await buildIdCardSheet([image(), image(90)], defaultIdCardSheetOptions),
    );
    expect(result.count).toBe(1);
    expect(result.view[2] / pointsPerMm).toBeCloseTo(210);
    expect(result.view[3] / pointsPerMm).toBeCloseTo(297);
    expect(result.labels).toEqual(["Front", "Back"]);
    expect(result.pictures).toHaveLength(2);
    const [front, back] = result.pictures;
    expect(front.x).toBeCloseTo(69);
    expect(front.y).toBeCloseTo(223);
    expect(front.width).toBeCloseTo(72);
    expect(front.height).toBeCloseTo(54);
    // A quarter turn swaps the aspect ratio while retaining the requested height.
    expect(back.x).toBeCloseTo(84.75);
    expect(back.y).toBeCloseTo(153);
    expect(back.width).toBeCloseTo(40.5);
    expect(back.height).toBeCloseTo(54);
    expect(back.matrix[1]).toBeGreaterThan(0);
    expect(back.matrix[2]).toBeLessThan(0);
  });

  it("centers a horizontal pair and positions half/three-quarter turns inside their boxes", async () => {
    const options: IdCardSheetOptions = {
      ...defaultIdCardSheetOptions,
      cardWidthMm: 80,
      cardHeightMm: 50,
      gapMm: 8,
      layout: "horizontal",
      alignment: "center",
      showLabels: false,
    };
    const result = await inspect(
      await buildIdCardSheet([image(180), image(270)], options),
    );
    expect(result.labels).toEqual([]);
    const [front, back] = result.pictures;
    expect(front.x).toBeCloseTo(21 + (80 - (50 * 4) / 3) / 2);
    expect(back.x).toBeCloseTo(109 + (80 - 37.5) / 2);
    expect(front.y).toBeCloseTo(123.5);
    expect(back.y).toBeCloseTo(123.5);
    expect(front.width / front.height).toBeCloseTo(4 / 3);
    expect(back.width / back.height).toBeCloseTo(3 / 4);
    expect(front.matrix[0]).toBeLessThan(0);
    expect(front.matrix[3]).toBeLessThan(0);
    expect(back.matrix[1]).toBeLessThan(0);
    expect(back.matrix[2]).toBeGreaterThan(0);
  });

  it("accepts a front-only sheet, including sizes which cannot fit a pair", async () => {
    const options = { ...defaultIdCardSheetOptions, cardHeightMm: 250 };
    expect(() => validateIdCardSheetOptions(options, 1)).not.toThrow();
    expect(() => validateIdCardSheetOptions(options, 2)).toThrow("do not fit");
    const bytes = await buildIdCardSheet([image()], options);
    const result = await inspect(bytes);
    expect(result.pictures).toHaveLength(1);
    expect(result.labels).toEqual(["Front"]);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });

  it("rejects invalid dimensions, ranges, enum values, and layouts that exceed A4 margins", () => {
    for (const values of [
      { cardWidthMm: Number.NaN },
      { cardHeightMm: Infinity },
      { gapMm: -1 },
      { cardWidthMm: 9 },
      { cardWidthMm: 191 },
      { cardHeightMm: 258 },
      { gapMm: 51 },
      { layout: "diagonal" },
      { alignment: "bottom" },
      { showLabels: "yes" },
      { layout: "horizontal", cardWidthMm: 100 },
      { cardHeightMm: 125, gapMm: 10 },
    ])
      expect(() =>
        validateIdCardSheetOptions({
          ...defaultIdCardSheetOptions,
          ...values,
        } as IdCardSheetOptions),
      ).toThrow();
    expect(() =>
      validateIdCardSheetOptions({
        ...defaultIdCardSheetOptions,
        cardHeightMm: 125,
        gapMm: 10,
        showLabels: false,
      }),
    ).not.toThrow();
  });

  it("rejects invalid source counts, types, rotations, and corrupt image data", async () => {
    await expect(
      buildIdCardSheet([], defaultIdCardSheetOptions),
    ).rejects.toThrow("front image");
    await expect(
      buildIdCardSheet([image(), image(), image()], defaultIdCardSheetOptions),
    ).rejects.toThrow("front image");
    await expect(
      buildIdCardSheet(
        [{ ...image(), mimeType: "image/svg+xml" }],
        defaultIdCardSheetOptions,
      ),
    ).rejects.toThrow("PNG or JPEG");
    await expect(
      buildIdCardSheet(
        [{ ...image(), rotation: 45 } as unknown as IdCardSheetImage],
        defaultIdCardSheetOptions,
      ),
    ).rejects.toThrow("rotation");
    await expect(
      buildIdCardSheet(
        [{ ...image(), bytes: new Uint8Array([1, 2, 3]) }],
        defaultIdCardSheetOptions,
      ),
    ).rejects.toThrow("could not be read");
  });

  it("honors cancellation checkpoints before embedding or returning a sheet", async () => {
    const cancellation = new DOMException("Cancelled", "AbortError");
    await expect(
      buildIdCardSheet([image()], defaultIdCardSheetOptions, async () => {
        throw cancellation;
      }),
    ).rejects.toBe(cancellation);
    let checks = 0;
    await buildIdCardSheet(
      [image(), image()],
      defaultIdCardSheetOptions,
      async () => {
        checks++;
      },
    );
    expect(checks).toBe(3);
  });
});
