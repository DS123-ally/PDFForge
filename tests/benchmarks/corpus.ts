import { deflateSync } from "node:zlib";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

export const corpusProfiles = [
  { id: "native-120", pages: 120, kind: "native" },
  { id: "scanned-12", pages: 12, kind: "scanned" },
  { id: "mixed-20", pages: 20, kind: "mixed" },
] as const;
export type CorpusProfile = (typeof corpusProfiles)[number];

/** Fixed dates, seeded pixels and ordered resources keep input bytes repeatable. */
export async function syntheticPdf(profile: CorpusProfile) {
  const pdf = await PDFDocument.create();
  pdf.setCreationDate(new Date("2026-01-01T00:00:00Z"));
  pdf.setModificationDate(new Date("2026-01-01T00:00:00Z"));
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let index = 0; index < profile.pages; index++) {
    const page = pdf.addPage([595, 842]);
    if (
      profile.kind === "scanned" ||
      (profile.kind === "mixed" && index % 2 === 0)
    ) {
      const image = await pdf.embedPng(syntheticPng(768, 1024, index + 1));
      page.drawImage(image, { width: 595, height: 842 });
    } else {
      for (let line = 0; line < 28; line++)
        page.drawText(
          `Synthetic page ${index + 1}, line ${line + 1}. Local document processing benchmark.`,
          {
            font,
            size: 10,
            x: 35,
            y: 790 - line * 24,
            color: rgb(0.1, 0.1, 0.1),
          },
        );
    }
    if (profile.kind === "mixed" && index % 5 === 0)
      page.setRotation(degrees(90));
  }
  return Buffer.from(await pdf.save());
}

/** A real PNG with CRCs, distinct seeded scan-like rows, and no external assets. */
export function syntheticPng(width: number, height: number, seed = 1) {
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    const row = y * (1 + width * 3);
    for (let x = 0; x < width; x++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const ink =
        y % 38 >= 16 &&
        y % 38 <= 22 &&
        x > 55 &&
        x < width - 50 &&
        (x + (seed % 11)) % 35 > 5;
      const value = ink ? 20 + (seed % 35) : 239 + (seed % 16);
      raw.fill(value, row + 1 + x * 3, row + 4 + x * 3);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
function chunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type), data]);
  let crc = 0xffffffff;
  for (const byte of body) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++)
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  const size = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([size, body, checksum]);
}
