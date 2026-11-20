import "regenerator-runtime/runtime";
import { SourceDocumentError } from "./read-source";

export type OfficeFontReport = {
  missing: string[];
  complete: boolean;
};

export function fontKey(name: string) {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

export function checkOfficeFontBudget(files: readonly File[]) {
  if (
    files.length > 8 ||
    files.reduce((sum, file) => sum + file.size, 0) > 32 * 1024 * 1024
  ) {
    throw new SourceDocumentError(
      "Choose up to eight font files, no more than 32 MB in total.",
    );
  }
}

export async function readOfficeFont(file: File) {
  const data = new Uint8Array(await file.arrayBuffer());
  const signature =
    data.length >= 4 ? new DataView(data.buffer).getUint32(0) : 0;
  if (signature !== 0x00010000 && signature !== 0x4f54544f) {
    throw new SourceDocumentError(
      "Choose a TrueType (.ttf) or OpenType (.otf) font file.",
    );
  }
  return { data, extension: signature === 0x4f54544f ? "otf" : "ttf" };
}

export async function identifyOfficeFont(file: File): Promise<string[]> {
  const { data } = await readOfficeFont(file);
  const { default: fontkit } = await import("@pdf-lib/fontkit");
  try {
    const font = fontkit.create(data);
    // Fontkit exposes localized OpenType family and typographic-family records.
    const { records } = (
      font as typeof font & {
        name: { records: Record<string, Record<string, string>> };
      }
    ).name;
    const families = [
      ...new Set([
        ...Object.values(records.fontFamily ?? {}),
        ...Object.values(records.preferredFamily ?? {}),
      ]),
    ].filter((name) => name.trim());
    if (families.length) return families;
  } catch {
    // A file can have a valid signature but no readable font name table.
  }
  // The layout engine may still accept a face whose names we cannot decode.
  return [];
}
