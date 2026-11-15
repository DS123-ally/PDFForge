import {
  degrees,
  PDFDocument,
  PDFName,
  StandardFonts,
  type PDFFont,
} from "pdf-lib";
import { applyBookmarks } from "./bookmarks";
import {
  formatBatesLabel,
  validateBatesSettings,
  type BatesSettings,
} from "./bates-numbering";
import { loadPdf } from "./load-pdf";
import { savePdf } from "./save-pdf";
import { PdfMergeCancelledError } from "./merge-pdf";

export type PacketOptions = BatesSettings & {
  title: string;
  subtitle: string;
  sections: { id: string; title: string }[];
};
type Input = { id: string; bytes: ArrayBuffer };
const sheet: [number, number] = [595.28, 841.89];
const margin = 48;
const contentWidth = sheet[0] - margin * 2;

// Wrap by glyph width, including long filenames without spaces, without dropping text.
function lines(text: string, font: PDFFont, size: number, width: number) {
  try {
    for (const paragraph of text.split(/\r?\n/)) font.encodeText(paragraph);
  } catch {
    throw new Error(
      "Cover and section titles must use characters supported by Helvetica. Please use a Latin-script title for this packet.",
    );
  }
  const result: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = "";
    for (const character of paragraph) {
      if (line && font.widthOfTextAtSize(line + character, size) > width) {
        const space = line.lastIndexOf(" ");
        if (space > 0) {
          result.push(line.slice(0, space));
          line = line.slice(space + 1);
        } else {
          result.push(line);
          line = "";
        }
      }
      line += character;
    }
    result.push(line);
  }
  return result;
}

export async function buildDocumentPacket(
  files: readonly Input[],
  options: PacketOptions,
  progress: (percent: number, message: string) => void = () => {},
  isCancelled: () => boolean = () => false,
) {
  const checkpoint = () => {
    if (isCancelled()) throw new PdfMergeCancelledError();
  };
  validateBatesSettings(options);
  if (!files.length) throw new Error("Choose at least one PDF.");
  if (
    !options.title.trim() ||
    options.title.length > 160 ||
    options.subtitle.length > 500
  )
    throw new Error(
      "Enter a cover title up to 160 characters and a subtitle up to 500 characters.",
    );
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const titleLines = lines(options.title, bold, 28, contentWidth);
  const subtitleLines = lines(options.subtitle, font, 12, contentWidth);
  if (
    titleLines.length > 8 ||
    subtitleLines.length > 16 ||
    700 - titleLines.length * 36 - 32 - (subtitleLines.length - 1) * 18 < 210
  )
    throw new Error("Shorten the cover text to fit one page.");
  const cover = pdf.addPage(sheet);
  const entries: {
    title: string;
    lines: string[];
    height: number;
    tocIndex: number;
    y: number;
    start: number;
    count: number;
  }[] = [];
  let tocIndex = 0,
    y = 735;
  for (const file of files) {
    const title = options.sections.find(
      (section) => section.id === file.id,
    )?.title;
    if (!title?.trim() || title.length > 160)
      throw new Error(
        "Each document needs a section title of 1–160 characters.",
      );
    const wrapped = lines(title, font, 12, contentWidth);
    const height = wrapped.length * 16 + 32;
    if (y - height < 80) {
      tocIndex++;
      y = 735;
    }
    entries.push({
      title,
      lines: wrapped,
      height,
      tocIndex,
      y,
      start: 0,
      count: 0,
    });
    y -= height;
  }
  const contents = Array.from({ length: tocIndex + 1 }, () =>
    pdf.addPage(sheet),
  );
  for (const [i, file] of files.entries()) {
    checkpoint();
    progress(
      Math.round((i / files.length) * 65),
      "Adding document " + (i + 1) + " of " + files.length,
    );
    const source = await loadPdf(file.bytes);
    if (!source.getPageCount())
      throw new Error("Each source PDF must contain at least one page.");
    // Flatten filled fields before copying pages so their visible values travel with the packet.
    if (source.getForm().getFields().length) source.getForm().flatten();
    entries[i].start = pdf.getPageCount() + 1;
    entries[i].count = source.getPageCount();
    const copied = await pdf.copyPages(source, source.getPageIndices());
    for (const page of copied) {
      checkpoint();
      pdf.addPage(page);
    }
  }
  formatBatesLabel(options, pdf.getPageCount() - 1);
  cover.drawText(titleLines.join("\n"), {
    font: bold,
    size: 28,
    lineHeight: 36,
    x: margin,
    y: 700,
  });
  cover.drawText(subtitleLines.join("\n"), {
    font,
    size: 12,
    lineHeight: 18,
    x: margin,
    y: 700 - titleLines.length * 36 - 32,
  });
  cover.drawText(
    files.length + " documents · " + pdf.getPageCount() + " pages",
    { font, size: 11, x: margin, y: 160 },
  );
  cover.drawText(
    formatBatesLabel(options, 0) +
      " – " +
      formatBatesLabel(options, pdf.getPageCount() - 1),
    { font, size: 10, x: margin, y: 136 },
  );
  contents.forEach((page, index) =>
    page.drawText("Contents" + (index ? " (continued)" : ""), {
      font: bold,
      size: 24,
      x: margin,
      y: 780,
    }),
  );
  for (const entry of entries) {
    const page = contents[entry.tocIndex];
    page.drawText(entry.lines.join("\n"), {
      font,
      size: 12,
      lineHeight: 16,
      x: margin,
      y: entry.y,
    });
    const detail =
      "Pages " +
      entry.start +
      "–" +
      (entry.start + entry.count - 1) +
      " · " +
      formatBatesLabel(options, entry.start - 1);
    page.drawText(detail, {
      font,
      size: 10,
      x: margin,
      y: entry.y - entry.lines.length * 16 - 2,
    });
    const link = pdf.context.register(
      pdf.context.obj({
        Type: "Annot",
        Subtype: "Link",
        Rect: [
          margin,
          entry.y - entry.height + 10,
          sheet[0] - margin,
          entry.y + 14,
        ],
        Border: [0, 0, 0],
        Dest: [pdf.getPage(entry.start - 1).ref, "Fit"],
      }),
    );
    page.node.addAnnot(link);
  }
  applyBookmarks(pdf, [
    { id: "cover", title: options.title, depth: 0, page: 1 },
    { id: "contents", title: "Contents", depth: 0, page: 2 },
    ...entries.map((entry, index) => ({
      id: "section-" + index,
      title: entry.title,
      depth: 0,
      page: entry.start,
    })),
  ]);
  pdf.catalog.set(PDFName.of("PageMode"), PDFName.of("UseOutlines"));
  pdf.setTitle(options.title);
  // Place Bates labels in the displayed bottom-right corner, including rotated/cropped pages.
  for (const [index, page] of pdf.getPages().entries()) {
    checkpoint();
    const box = page.getCropBox();
    const angle = ((page.getRotation().angle % 360) + 360) % 360;
    const radians = (angle * Math.PI) / 180;
    const width = angle === 90 || angle === 270 ? box.height : box.width;
    const text = formatBatesLabel(options, index);
    const size = Math.min(
      10,
      Math.max(1, (width - 24) / font.widthOfTextAtSize(text, 1)),
    );
    const x = Math.max(12, width - 24 - font.widthOfTextAtSize(text, size)),
      y = 24;
    const origins: Record<number, [number, number]> = {
      0: [box.x, box.y],
      90: [box.x + box.width, box.y],
      180: [box.x + box.width, box.y + box.height],
      270: [box.x, box.y + box.height],
    };
    const [ox, oy] = origins[angle] ?? origins[0];
    page.drawText(text, {
      font,
      size,
      x: ox + x * Math.cos(radians) - y * Math.sin(radians),
      y: oy + x * Math.sin(radians) + y * Math.cos(radians),
      rotate: degrees(angle),
    });
  }
  progress(95, "Saving packet");
  const bytes = await savePdf(pdf);
  checkpoint();
  return {
    fileCount: files.length,
    totalPages: pdf.getPageCount(),
    filename: "document-packet.pdf",
    outputMimeType: "application/pdf",
    outputBytes: bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer,
  };
}
