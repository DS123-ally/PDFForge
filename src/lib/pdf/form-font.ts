import "regenerator-runtime/runtime";
import { StandardFonts, type PDFDocument, type PDFFont } from "pdf-lib";

export type FormFontOptions = {
  customFont?: Uint8Array;
  loadFont?: (name: string) => Promise<Uint8Array>;
};

export function createFormFontResolver(
  pdf: PDFDocument,
  options: FormFontOptions = {},
) {
  const fonts = new Map<string, Promise<PDFFont>>();
  async function load(name: string) {
    let pending = fonts.get(name);
    if (!pending) {
      pending = (async () => {
        if (name === "Helvetica") return pdf.embedFont(StandardFonts.Helvetica);
        const { default: fontkit } = await import("@pdf-lib/fontkit");
        pdf.registerFontkit(fontkit);
        const bytes =
          name === "custom"
            ? options.customFont!
            : options.loadFont
              ? await options.loadFont(name)
              : await fetch("/form-fonts/" + name + ".ttf").then(
                  async (response) => {
                    if (!response.ok)
                      throw new Error(
                        "The local language font could not be loaded. Reconnect to load it, or choose a font file.",
                      );
                    return new Uint8Array(await response.arrayBuffer());
                  },
                );
        if (!bytes.length || bytes.length > 25 * 1024 * 1024)
          throw new Error("Choose a font smaller than 25 MB.");
        return pdf.embedFont(bytes, { subset: true });
      })();
      fonts.set(name, pending);
    }
    return pending;
  }
  return async (text: string): Promise<PDFFont> => {
    const normalized = text.replace(/[\r\n\t]/g, " ");
    if (!options.customFont) {
      const standard = await load("Helvetica");
      try {
        standard.encodeText(normalized);
        return standard;
      } catch {
        /* Embed a Unicode font below. */
      }
    }
    const candidates = options.customFont
      ? ["custom"]
      : /[\u0900-\u097f]/u.test(text)
        ? ["NotoSansDevanagari-Regular", "NotoSans-Regular"]
        : ["NotoSans-Regular", "NotoSansDevanagari-Regular"];
    for (const name of candidates) {
      const font = await load(name);
      const supported = new Set(font.getCharacterSet());
      if (
        [...normalized].every(
          (character) =>
            supported.has(character.codePointAt(0)!) ||
            /[\u200c\u200d]/u.test(character),
        )
      )
        return font;
    }
    throw new Error(
      "The selected fonts do not cover all these characters. Choose a TTF or OTF font that supports the language, then save again.",
    );
  };
}
