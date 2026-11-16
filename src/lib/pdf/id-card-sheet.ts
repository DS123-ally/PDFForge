import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { savePdf } from "@/lib/pdf/save-pdf";

export type IdCardSheetOptions = {
  cardWidthMm: number;
  cardHeightMm: number;
  gapMm: number;
  layout: "vertical" | "horizontal";
  alignment: "top" | "center";
  showLabels: boolean;
};

export type IdCardSheetImage = {
  bytes: ArrayBuffer | Uint8Array;
  mimeType: string;
  /** Counterclockwise rotation, matching PDF page coordinates. */
  rotation: 0 | 90 | 180 | 270;
};

export const defaultIdCardSheetOptions: IdCardSheetOptions = {
  cardWidthMm: 85.6,
  cardHeightMm: 54,
  gapMm: 10,
  layout: "vertical",
  alignment: "top",
  showLabels: true,
};

const pointsPerMm = 72 / 25.4;
const pageWidthMm = 210;
const pageHeightMm = 297;
const marginMm = 10;
const captionHeightMm = 6;

function layoutDimensions(options: IdCardSheetOptions, imageCount: number) {
  const sideHeight =
    options.cardHeightMm + (options.showLabels ? captionHeightMm : 0);
  return {
    sideHeight,
    width:
      options.layout === "horizontal"
        ? options.cardWidthMm * imageCount + options.gapMm * (imageCount - 1)
        : options.cardWidthMm,
    height:
      options.layout === "vertical"
        ? sideHeight * imageCount + options.gapMm * (imageCount - 1)
        : sideHeight,
  };
}

export function validateIdCardSheetOptions(
  options: IdCardSheetOptions,
  imageCount: 1 | 2 = 2,
) {
  if (imageCount !== 1 && imageCount !== 2)
    throw new Error("Choose a front image and, optionally, a back image.");
  for (const [name, value, minimum, maximum] of [
    ["Card width", options.cardWidthMm, 10, 190],
    ["Card height", options.cardHeightMm, 10, 257],
    ["Spacing", options.gapMm, 0, 50],
  ] as const) {
    if (!Number.isFinite(value) || value < minimum || value > maximum)
      throw new Error(
        name + " must be between " + minimum + " and " + maximum + " mm.",
      );
  }
  if (!["vertical", "horizontal"].includes(options.layout))
    throw new Error("Choose a stacked or side-by-side layout.");
  if (!["top", "center"].includes(options.alignment))
    throw new Error("Choose top or center alignment.");
  if (typeof options.showLabels !== "boolean")
    throw new Error("Choose whether to include side labels.");

  const block = layoutDimensions(options, imageCount);
  const topMargin = options.alignment === "top" ? 20 : marginMm;
  if (
    block.width > pageWidthMm - marginMm * 2 + 0.000001 ||
    block.height > pageHeightMm - topMargin - marginMm + 0.000001
  ) {
    throw new Error(
      "These sides do not fit on one A4 sheet. Reduce the card size or spacing, hide labels, or change the layout.",
    );
  }
}

/** Place one or two complete images inside physical-size boxes on one A4 sheet. */
export async function buildIdCardSheet(
  images: readonly IdCardSheetImage[],
  options: IdCardSheetOptions,
  checkpoint: () => Promise<void> = async () => {},
): Promise<Uint8Array> {
  if (images.length !== 1 && images.length !== 2)
    throw new Error("Choose a front image and, optionally, a back image.");
  validateIdCardSheetOptions(options, images.length);
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([
    pageWidthMm * pointsPerMm,
    pageHeightMm * pointsPerMm,
  ]);
  const font = options.showLabels
    ? await pdf.embedFont(StandardFonts.Helvetica)
    : undefined;
  const block = layoutDimensions(options, images.length);
  const blockLeft = (pageWidthMm - block.width) / 2;
  const blockTop =
    options.alignment === "top"
      ? pageHeightMm - 20
      : (pageHeightMm + block.height) / 2;

  for (const [index, source] of images.entries()) {
    await checkpoint();
    const label = index === 0 ? "Front" : "Back";
    if (![0, 90, 180, 270].includes(source.rotation))
      throw new Error(label + " rotation must be 0, 90, 180, or 270 degrees.");
    if (!["image/png", "image/jpeg"].includes(source.mimeType))
      throw new Error(label + " must be a PNG or JPEG image.");

    const embedded = await (async () => {
      try {
        return source.mimeType === "image/png"
          ? await pdf.embedPng(source.bytes)
          : await pdf.embedJpg(source.bytes);
      } catch {
        throw new Error(
          label + " image could not be read. Choose a valid PNG or JPEG.",
        );
      }
    })();
    if (
      !Number.isFinite(embedded.width) ||
      !Number.isFinite(embedded.height) ||
      embedded.width <= 0 ||
      embedded.height <= 0
    )
      throw new Error(label + " image has invalid dimensions.");

    const boxLeft =
      (blockLeft +
        (options.layout === "horizontal"
          ? index * (options.cardWidthMm + options.gapMm)
          : 0)) *
      pointsPerMm;
    const boxBottom =
      (blockTop -
        (options.layout === "vertical"
          ? index * (block.sideHeight + options.gapMm)
          : 0) -
        options.cardHeightMm) *
      pointsPerMm;
    const boxWidth = options.cardWidthMm * pointsPerMm;
    const boxHeight = options.cardHeightMm * pointsPerMm;
    const sideways = source.rotation === 90 || source.rotation === 270;
    const scale = Math.min(
      boxWidth / (sideways ? embedded.height : embedded.width),
      boxHeight / (sideways ? embedded.width : embedded.height),
    );
    const width = embedded.width * scale;
    const height = embedded.height * scale;
    const visibleWidth = sideways ? height : width;
    const visibleHeight = sideways ? width : height;
    const left = boxLeft + (boxWidth - visibleWidth) / 2;
    const bottom = boxBottom + (boxHeight - visibleHeight) / 2;
    // PDF rotation uses the lower-left image corner as its origin.
    const origin = {
      0: { x: left, y: bottom },
      90: { x: left + height, y: bottom },
      180: { x: left + width, y: bottom + height },
      270: { x: left, y: bottom + width },
    }[source.rotation];
    page.drawImage(embedded, {
      ...origin,
      width,
      height,
      rotate: degrees(source.rotation),
    });
    if (font) {
      const size = 10;
      page.drawText(label, {
        x: boxLeft + (boxWidth - font.widthOfTextAtSize(label, size)) / 2,
        y: boxBottom - (captionHeightMm * pointsPerMm) / 2 - size / 3,
        size,
        font,
        color: rgb(0.35, 0.35, 0.35),
      });
    }
  }
  await checkpoint();
  return savePdf(pdf);
}
