import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";

type PdfApi = Pick<typeof import("pdfjs-dist"), "OPS" | "Util">;
type PageFacts = {
  number: number;
  width: number;
  height: number;
  rotation: number;
  ppi: number | null;
  incomplete: boolean;
};
export type PrintPage = PageFacts & { findings: string[] };
const mm = (points: number) => Math.round((points * 25.4) / 72);
export const paperSize = (width: number, height: number) =>
  mm(width) + " × " + mm(height) + " mm";

// Work in PDF user space until converting the drawn image dimensions to inches.
async function largeImagePpi(page: PDFPageProxy, { OPS, Util }: PdfApi) {
  const { fnArray, argsArray } = await page.getOperatorList({
    intent: "print",
  });
  const [left, bottom, right, top] = page.view;
  const area = (right - left) * (top - bottom);
  let matrix = [1, 0, 0, 1, 0, 0];
  const stack: number[][] = [];
  let lowest = Infinity;
  for (let i = 0; i < fnArray.length; i++) {
    const op = fnArray[i],
      args = argsArray[i];
    if (
      op === OPS.save ||
      op === OPS.paintFormXObjectBegin ||
      op === OPS.beginGroup
    ) {
      stack.push(matrix);
      if (op === OPS.paintFormXObjectBegin && args[0])
        matrix = Util.transform(matrix, args[0]);
    } else if (
      op === OPS.restore ||
      op === OPS.paintFormXObjectEnd ||
      op === OPS.endGroup
    ) {
      matrix = stack.pop() ?? [1, 0, 0, 1, 0, 0];
    } else if (op === OPS.transform) {
      matrix = Util.transform(matrix, args);
    } else if (
      op === OPS.paintImageXObject ||
      op === OPS.paintInlineImageXObject
    ) {
      const [a, b, c, d, e, f] = matrix;
      // Ignore small illustrations and images placed outside the printable page.
      if (
        Math.abs(a * d - b * c) < area * 0.25 ||
        Math.max(e, e + a, e + c, e + a + c) <= left ||
        Math.min(e, e + a, e + c, e + a + c) >= right ||
        Math.max(f, f + b, f + d, f + b + d) <= bottom ||
        Math.min(f, f + b, f + d, f + b + d) >= top
      )
        continue;
      const [width, height] =
        op === OPS.paintImageXObject
          ? [args[1], args[2]]
          : [args[0].width, args[0].height];
      if (width > 0 && height > 0)
        lowest = Math.min(
          lowest,
          (72 / page.userUnit) *
            Math.min(width / Math.hypot(a, b), height / Math.hypot(c, d)),
        );
    }
  }
  return Number.isFinite(lowest) ? lowest : null;
}

export function reviewPrintPages(pages: PageFacts[]): PrintPage[] {
  const sizes: { short: number; long: number; count: number }[] = [];
  const rotations = new Map<number, number>();
  const orientations = new Map<string, number>();
  function orientation(page: PageFacts) {
    if (Math.abs(page.width - page.height) <= 72 / 25.4) return "square";
    return page.width > page.height ? "landscape" : "portrait";
  }
  const groups = pages.map((page) => {
    if (!page.width) return null;
    const short = Math.min(page.width, page.height),
      long = Math.max(page.width, page.height);
    // Allow one millimetre of variation from PDF authoring and unit conversion.
    let group = sizes.find(
      (size) =>
        Math.abs(short - size.short) <= 72 / 25.4 &&
        Math.abs(long - size.long) <= 72 / 25.4,
    );
    if (!group) {
      group = { short, long, count: 0 };
      sizes.push(group);
    }
    group.count++;
    const layout = orientation(page);
    orientations.set(layout, (orientations.get(layout) ?? 0) + 1);
    rotations.set(page.rotation, (rotations.get(page.rotation) ?? 0) + 1);
    return group;
  });
  const commonSize = sizes.reduce<(typeof sizes)[number] | undefined>(
    (best, g) => (!best || g.count > best.count ? g : best),
    undefined,
  );
  const commonRotation = [...rotations].sort((a, b) => b[1] - a[1])[0]?.[0];
  const commonOrientation = [...orientations].sort(
    (a, b) => b[1] - a[1],
  )[0]?.[0];
  return pages.map((page, i) => {
    const findings: string[] = [];
    if (groups[i] && commonSize && groups[i] !== commonSize)
      findings.push(
        "Different paper size. The reference sheet is " +
          paperSize(commonSize.short, commonSize.long) +
          ".",
      );
    if (page.width && page.rotation !== commonRotation)
      findings.push(
        "Rotation differs from the reference rotation of " +
          commonRotation +
          "°. Check the preview for sideways or inverted content.",
      );
    else if (page.width && page.rotation === 180)
      findings.push(
        "Page is rotated 180°. Check that the content prints upright.",
      );
    else if (page.width && orientation(page) !== commonOrientation)
      findings.push(
        "Page orientation is " +
          orientation(page) +
          "; the reference orientation is " +
          commonOrientation +
          ". Check the sheet layout before printing.",
      );
    if (page.ppi !== null && page.ppi < 150)
      findings.push(
        "A large image is about " +
          Math.round(page.ppi) +
          " PPI at actual size and may print blurry.",
      );
    if (page.incomplete)
      findings.push("Checks incomplete. Review this page manually.");
    return { ...page, findings };
  });
}

export async function inspectPrintPages(
  pdf: PDFDocumentProxy,
  api: PdfApi,
  signal: AbortSignal,
  progress: (done: number) => void,
) {
  const pages: PageFacts[] = [];
  for (let number = 1; number <= pdf.numPages; number++) {
    signal.throwIfAborted();
    const facts: PageFacts = {
      number,
      width: 0,
      height: 0,
      rotation: 0,
      ppi: null,
      incomplete: false,
    };
    let page: PDFPageProxy | undefined;
    try {
      page = await pdf.getPage(number);
      const view = page.getViewport({ scale: 1 });
      facts.width = view.width;
      facts.height = view.height;
      facts.rotation = page.rotate;
      facts.ppi = await largeImagePpi(page, api);
    } catch {
      signal.throwIfAborted();
      facts.incomplete = true;
    } finally {
      page?.cleanup();
    }
    pages.push(facts);
    progress(number);
  }
  return reviewPrintPages(pages);
}
