import { boundedRenderScale } from "@/lib/performance/resource-limits";
import { pageCheckpoint } from "@/lib/performance/page-work";
import {
  PDFDocument,
  StandardFonts,
  setTextRenderingMode,
  TextRenderingMode,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";

import JSZip from "jszip";

import { docxFidelityWarnings } from "@/lib/convert/docx-fidelity";
import { SourceDocumentError } from "@/lib/convert/read-source";
import { savePdf } from "@/lib/pdf/save-pdf";

import "./docx-fonts.css";
import { bundledWordFamilies } from "@/lib/convert/docx-font-names";

const maxDocxPages = 120;
const jpegQuality = 0.92;
const pixelRatio = 2;

const layoutStyle = `
.docx-layout-host {
  position: fixed;
  left: 0;
  top: 0;
  opacity: 0;
  width: max-content;
  height: max-content;
  pointer-events: none;
  background: #ffffff;
  color: #111111;
}
.docx-layout-host .docx-page-wrapper {
  background: #ffffff !important;
  padding: 0 !important;
}
.docx-layout-host section.docx-page {
  overflow: visible !important;
}
.docx-layout-host section.docx-page > header,
.docx-layout-host section.docx-page > footer {
  overflow: visible !important;
}
.docx-layout-host img {
  max-width: none !important;
}
`;

export async function renderDocxLayoutToPdf(
  bytes: Uint8Array,
  onProgress?: (message: string) => void,
  signal?: AbortSignal,
) {
  if (typeof document === "undefined") {
    throw new SourceDocumentError(
      "Word pages can only be drawn in the browser.",
    );
  }

  const [{ renderAsync }, { toCanvas }] = await Promise.all([
    import("docx-preview"),
    import("html-to-image"),
  ]);
  const host = document.createElement("div");
  const style = document.createElement("style");
  const body = document.createElement("div");
  const warnings: string[] = [];

  host.className = "docx-layout-host";
  host.setAttribute("aria-hidden", "true");
  style.textContent = layoutStyle;
  host.append(style, body);
  document.body.append(host);

  try {
    onProgress?.("Drawing the Word pages in this tab");
    const prepared = await prepareDocxSource(bytes);
    const { fontNames } = prepared;
    warnings.push(...prepared.warnings);
    installFallbackFaces(fontNames);
    await loadBundledWordFonts(fontNames);
    await renderAsync(copyBytes(prepared.bytes), body, body, {
      breakPages: true,
      className: "docx-page",
      experimental: true,
      ignoreFonts: false,
      ignoreHeight: false,
      ignoreWidth: false,
      inWrapper: true,
      renderEndnotes: true,
      renderFooters: true,
      renderFootnotes: true,
      ignoreLastRenderedPageBreak: false,
      renderHeaders: true,
      useBase64URL: true,
    });
    await document.fonts.ready;
    await wait(700);
    await decodeImages(host);

    const drawnPages = [...body.querySelectorAll("section.docx-page")].filter(
      (node): node is HTMLElement => node instanceof HTMLElement,
    );

    await pinFloatingImages(drawnPages);
    const pages = drawnPages.filter(pageHasContent);

    if (pages.length === 0) {
      throw new SourceDocumentError("This Word file has no pages to draw.");
    }

    if (pages.length > maxDocxPages) {
      throw new SourceDocumentError(
        `This Word file has more than ${maxDocxPages} pages. Split it, then convert each part.`,
      );
    }

    const fontEmbedCSS = fontFaceCss(fontNames) || undefined;

    const pdf = await PDFDocument.create();
    const textFont = await pdf.embedFont(StandardFonts.Helvetica);

    for (const [index, page] of pages.entries()) {
      await pageCheckpoint({ signal }, index, pages.length);
      const width = cssPoints(page.style.width, page.offsetWidth);
      const height = cssPoints(
        page.style.minHeight || page.style.height,
        page.offsetHeight,
      );
      await revealPageContent(page);
      const pageHeightPx = (height * 96) / 72;
      const textRuns = collectTextRuns(page);
      const contentHeightPx = measuredContentHeight(
        page,
        textRuns,
        pageHeightPx,
      );
      const slices = Math.max(
        1,
        Math.ceil((contentHeightPx - 4) / pageHeightPx),
      );

      if (pdf.getPageCount() + slices > maxDocxPages) {
        throw new SourceDocumentError(
          `This Word file needs more than ${maxDocxPages} PDF pages. Split it, then convert each part.`,
        );
      }

      if (
        slices > 1 &&
        !warnings.some((warning) => warning.includes("overflowed"))
      ) {
        warnings.push(
          "Content overflowed a saved Word page and continued onto extra PDF pages. Review the page breaks in the preview.",
        );
      }

      for (let slice = 0; slice < slices; slice += 1) {
        await pageCheckpoint({ signal }, slice, slices);
        onProgress?.(
          slices === 1
            ? `Drawing page ${index + 1} of ${pages.length}`
            : `Drawing section ${index + 1}, page ${slice + 1} of ${slices}`,
        );
        const canvas =
          slices === 1
            ? await capturePage(page, fontEmbedCSS, toCanvas, warnings)
            : await capturePageSlice(
                page,
                slice * pageHeightPx,
                pageHeightPx,
                fontEmbedCSS,
                toCanvas,
                warnings,
              );
        const jpeg = await canvasToJpeg(canvas);
        const image = await pdf.embedJpg(jpeg);
        const pdfPage = pdf.addPage([width, height]);

        pdfPage.drawImage(image, { height, width, x: 0, y: 0 });
        drawSelectableText(
          pdfPage,
          textRuns,
          height,
          textFont,
          slice * pageHeightPx,
          pageHeightPx,
        );
        canvas.width = 0;
        canvas.height = 0;
      }
    }

    return {
      bytes: await savePdf(pdf),
      pageCount: pdf.getPageCount(),
      replacedCharacters: 0,
      warnings,
    };
  } catch (error) {
    throw asLayoutError(error);
  } finally {
    host.remove();
  }
}

async function prepareDocxSource(bytes: Uint8Array) {
  const zip = await JSZip.loadAsync(bytes);
  const xml = (await zip.file("word/fontTable.xml")?.async("string")) ?? "";
  const names = new Set<string>();

  for (const match of xml.matchAll(/\bw:name="([^"]+)"/g)) {
    const name = match[1];

    if (name && !/wingdings|webdings|^symbol$|mt extra/i.test(name)) {
      names.add(name);
    }
  }

  if (names.size === 0) {
    names.add("Calibri");
  }

  const parts = Object.keys(zip.files).filter((name) =>
    /^word\/(document|header\d+|footer\d+)\.xml$/i.test(name),
  );
  const xmlParts: string[] = [];

  for (const name of parts) {
    const part = await zip.file(name)?.async("string");

    if (!part) {
      continue;
    }

    xmlParts.push(part);

    if (part.includes("<mc:AlternateContent")) {
      zip.file(name, replaceGroupedDrawings(part));
    }
  }

  const fontNames = [...names];

  return {
    bytes: await zip.generateAsync({ type: "uint8array" }),
    fontNames,
    warnings: docxFidelityWarnings(xmlParts, fontNames),
  };
}

function installFallbackFaces(names: readonly string[]) {
  const known = new Set<string>(bundledWordFamilies);
  const sans = fontFaceCss(["Noto Sans"]);
  const serif = fontFaceCss(["Noto Serif"]);
  const devanagari = fontFaceCss(["Noto Sans Devanagari"]);
  const rules: string[] = [];

  for (const name of names) {
    if (known.has(name)) {
      continue;
    }

    const source = /mangal|nirmala|kokila|devanagari|hindi/i.test(name)
      ? devanagari || sans
      : /serif|times|garamond|georgia|cambria|palatino|baskerville|caslon|constantia|antiqua|bookman/i.test(
            name,
          )
        ? serif || sans
        : sans;

    if (!source) {
      continue;
    }

    const family = name.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
    rules.push(
      source
        .replaceAll(
          'font-family: "Noto Sans Devanagari"',
          `font-family: "${family}"`,
        )
        .replaceAll('font-family: "Noto Serif"', `font-family: "${family}"`)
        .replaceAll('font-family: "Noto Sans"', `font-family: "${family}"`)
        .replaceAll(
          "font-family: Noto Sans Devanagari",
          `font-family: "${family}"`,
        )
        .replaceAll("font-family: Noto Serif", `font-family: "${family}"`)
        .replaceAll("font-family: Noto Sans", `font-family: "${family}"`),
    );
  }

  if (rules.length === 0) {
    return;
  }

  const existing = document.getElementById("docx-font-aliases");
  const style =
    existing instanceof HTMLStyleElement
      ? existing
      : document.createElement("style");
  style.id = "docx-font-aliases";
  style.textContent = rules.join("\n");

  if (!existing) {
    document.head.append(style);
  }
}

function fontFaceCss(families: readonly string[]) {
  const wanted = new Set(families);
  const rules: string[] = [];

  for (const sheet of document.styleSheets) {
    let cssRules: CSSRuleList;

    try {
      cssRules = sheet.cssRules;
    } catch {
      continue;
    }

    for (const rule of cssRules) {
      if (!(rule instanceof CSSFontFaceRule)) {
        continue;
      }

      const family = rule.style
        .getPropertyValue("font-family")
        .replaceAll('"', "")
        .trim();

      if (wanted.has(family)) {
        rules.push(rule.cssText);
      }
    }
  }

  return rules.join("\n");
}

async function loadBundledWordFonts(families: readonly string[]) {
  await Promise.all(
    families.flatMap((family) =>
      [
        document.fonts.load(`400 16px "${family}"`),
        document.fonts.load(`italic 400 16px "${family}"`),
        document.fonts.load(`700 16px "${family}"`),
        document.fonts.load(`italic 700 16px "${family}"`),
      ].map((pending) => pending.catch(() => undefined)),
    ),
  );
}

function replaceGroupedDrawings(xml: string) {
  return xml.replace(
    /<mc:AlternateContent\b[^>]*>[\s\S]*?<\/mc:AlternateContent>/g,
    (block) => {
      if (!block.includes("<wpg:") && !block.includes("<wps:")) {
        return block;
      }

      const fallback = /<mc:Fallback>([\s\S]*?)<\/mc:Fallback>/.exec(block);
      return fallback?.[1]?.trim() ? fallback[1] : block;
    },
  );
}

function pageHasContent(section: HTMLElement) {
  const article = section.querySelector(":scope > article");
  const root = article instanceof HTMLElement ? article : section;

  if (root.querySelector("img, svg")) {
    return true;
  }

  return root.innerText.replace(/\s+/g, "").length > 0;
}

async function pinFloatingImages(pages: readonly HTMLElement[]) {
  await new Promise((resolve) => {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => resolve(undefined)),
    );
  });

  for (const [index, section] of pages.entries()) {
    section.style.position = "relative";
    const images = [...section.querySelectorAll("img")];

    for (const image of images) {
      const parent = image.parentElement;

      if (!parent || parent === section) {
        continue;
      }

      const parentWidth = Number.parseFloat(parent.style.width);
      const parentHeight = Number.parseFloat(parent.style.height);

      if (parentWidth !== 0 && parentHeight !== 0) {
        continue;
      }

      const width = cssPixels(image.style.width) || image.offsetWidth;
      const height = cssPixels(image.style.height) || image.offsetHeight;

      if (width < 8 || height < 8) {
        continue;
      }

      const anchor = parent.getBoundingClientRect();
      const sectionRect = section.getBoundingClientRect();
      const left = anchor.left - sectionRect.left + cssPixels(image.style.left);
      let top = anchor.top - sectionRect.top + cssPixels(image.style.top);
      let targetIndex = index;

      while (top < -8 && targetIndex > 0) {
        top += pages[targetIndex - 1]?.offsetHeight ?? 0;
        targetIndex -= 1;
      }

      const target = pages[targetIndex] ?? section;
      image.style.position = "absolute";
      image.style.left = `${Math.max(0, left)}px`;
      image.style.top = `${Math.max(0, top)}px`;
      image.style.width = `${width}px`;
      image.style.height = `${height}px`;
      image.style.maxWidth = "none";
      image.style.margin = "0";
      image.style.zIndex = "3";
      target.append(image);

      if (parent.childElementCount === 0) {
        parent.remove();
      }
    }
  }
}

function cssPixels(value: string) {
  const match = /^(-?[\d.]+)(px|pt|in|cm|mm)$/i.exec(value.trim());

  if (!match?.[1] || !match[2]) {
    return 0;
  }

  const amount = Number(match[1]);

  switch (match[2].toLowerCase()) {
    case "px":
      return amount;
    case "pt":
      return (amount * 96) / 72;
    case "in":
      return amount * 96;
    case "cm":
      return (amount * 96) / 2.54;
    case "mm":
      return (amount * 96) / 25.4;
    default:
      return 0;
  }
}

async function revealPageContent(section: HTMLElement) {
  section.style.overflow = "visible";
  const header = section.querySelector(":scope > header");

  if (header instanceof HTMLElement) {
    header.style.overflow = "visible";
    const contentTallerThanBox = header.scrollHeight > header.clientHeight + 4;

    if (contentTallerThanBox) {
      header.style.height = "auto";
      header.style.minHeight = "auto";
    }
  }

  section.querySelectorAll("img").forEach((image) => {
    image.style.maxWidth = "none";
    let node = image.parentElement;

    while (node && node !== section) {
      const width = Number.parseFloat(node.style.width);
      const height = Number.parseFloat(node.style.height);

      if (width === 0 || height === 0) {
        node.style.overflow = "visible";
      }

      node = node.parentElement;
    }
  });

  await new Promise((resolve) => {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => resolve(undefined)),
    );
  });

  if (section.scrollHeight > section.offsetHeight + 1) {
    section.style.minHeight = `${section.scrollHeight}px`;
  }
}

async function capturePage(
  node: HTMLElement,
  fontEmbedCSS: string | undefined,
  toCanvas: typeof import("html-to-image").toCanvas,
  warnings: string[],
) {
  const options = {
    backgroundColor: "#ffffff",
    cacheBust: false,
    pixelRatio: boundedRenderScale(
      Math.max(1, node.offsetWidth),
      Math.max(1, node.offsetHeight),
      pixelRatio,
    ),
    style: {
      boxShadow: "none",
      margin: "0px",
    },
  };
  if (
    options.pixelRatio < pixelRatio &&
    !warnings.some((warning) => warning.includes("canvas budget"))
  )
    warnings.push(
      "Some Word pages were drawn at a lower resolution to fit the local canvas budget.",
    );

  try {
    return await toCanvas(node, {
      ...options,
      fontEmbedCSS,
      skipFonts: fontEmbedCSS === undefined,
    });
  } catch (error) {
    if (!warnings.some((warning) => warning.includes("fonts"))) {
      warnings.push(
        "Some fonts could not be copied, so this device's fonts were used.",
      );
    }

    try {
      return await toCanvas(node, {
        ...options,
        skipFonts: true,
      });
    } catch {
      throw asLayoutError(error);
    }
  }
}

async function capturePageSlice(
  page: HTMLElement,
  top: number,
  height: number,
  fontEmbedCSS: string | undefined,
  toCanvas: typeof import("html-to-image").toCanvas,
  warnings: string[],
) {
  const viewport = document.createElement("div");
  const originalTransform = page.style.transform;
  const originalMargin = page.style.margin;
  viewport.style.width = `${page.offsetWidth}px`;
  viewport.style.height = `${height}px`;
  viewport.style.overflow = "hidden";
  viewport.style.background = "#ffffff";
  page.replaceWith(viewport);
  viewport.append(page);

  try {
    page.style.margin = "0";
    page.style.transform = `translateY(-${top}px)`;
    return await capturePage(viewport, fontEmbedCSS, toCanvas, warnings);
  } finally {
    page.style.transform = originalTransform;
    page.style.margin = originalMargin;
    viewport.replaceWith(page);
  }
}

function drawSelectableText(
  pdfPage: PDFPage,
  runs: readonly TextRun[],
  pageHeight: number,
  font: PDFFont,
  sliceTopPx: number,
  sliceHeightPx: number,
) {
  const visibleRuns = runs.filter(
    (run) => run.top >= sliceTopPx && run.top < sliceTopPx + sliceHeightPx,
  );

  if (visibleRuns.length === 0) {
    return;
  }

  pdfPage.pushOperators(setTextRenderingMode(TextRenderingMode.Invisible));

  for (const run of visibleRuns) {
    const text = textFontCanDraw(font, run.text);

    if (!text) {
      continue;
    }

    pdfPage.drawText(text, {
      font,
      size: run.size,
      x: run.x,
      y: pageHeight - (run.top - sliceTopPx) * (72 / 96) - run.size * 0.82,
    });
  }
}

type TextRun = { size: number; text: string; top: number; x: number };

function measuredContentHeight(
  page: HTMLElement,
  runs: readonly TextRun[],
  pageHeightPx: number,
) {
  let bottom = pageHeightPx;

  for (const run of runs) {
    bottom = Math.max(bottom, run.top + (run.size * 96) / 72 + 8);
  }

  const pageTop = page.getBoundingClientRect().top;

  for (const element of page.querySelectorAll("img, svg, canvas")) {
    bottom = Math.max(bottom, element.getBoundingClientRect().bottom - pageTop);
  }

  return bottom <= pageHeightPx + 24 ? pageHeightPx : bottom + 8;
}

function collectTextRuns(page: HTMLElement) {
  const pageRect = page.getBoundingClientRect();
  const scale = 72 / 96;
  const runs: TextRun[] = [];
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();

  while (node) {
    const value = (node.textContent ?? "").replace(/\u00a0/g, " ");
    const parent = node.parentElement;

    if (parent && value.trim()) {
      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = [...range.getClientRects()].filter(
        (rect) => rect.width > 0 && rect.height > 0,
      );

      if (rects.length === 0) {
        const parentRect = parent.getBoundingClientRect();

        if (parentRect.width > 0 && parentRect.height > 0) {
          rects.push(parentRect);
        }
      }
      const size = Math.max(
        4,
        Number.parseFloat(getComputedStyle(parent).fontSize) * scale || 11,
      );
      const slices =
        rects.length > 1 ? splitTextAcrossRects(value, rects, parent) : [value];

      rects.forEach((rect, index) => {
        const text = (slices[index] ?? "").replace(/[\r\n\t]+/g, " ");

        if (!text.trim()) {
          return;
        }

        runs.push({
          size,
          text,
          x: (rect.left - pageRect.left) * scale,
          top: rect.top - pageRect.top,
        });
      });
      range.detach();
    }

    node = walker.nextNode();
  }

  if (runs.length === 0) {
    const plain = page.innerText.replace(/\s+/g, " ").trim();

    if (plain) {
      runs.push({
        size: 12,
        text: plain,
        x: 48,
        top: 96,
      });
    }
  }

  return runs;
}

function splitTextAcrossRects(
  value: string,
  rects: DOMRect[],
  parent: HTMLElement,
) {
  const context = document.createElement("canvas").getContext("2d");

  if (!context) {
    return [value];
  }

  const computed = getComputedStyle(parent);
  context.font = computed.font;
  const slices: string[] = [];
  let remaining = value;

  for (const [index, rect] of rects.entries()) {
    if (index === rects.length - 1) {
      slices.push(remaining);
      break;
    }

    let count = 0;

    while (
      count < remaining.length &&
      context.measureText(remaining.slice(0, count + 1)).width <= rect.width + 1
    ) {
      count += 1;
    }

    const slice = remaining.slice(0, Math.max(count, 1));
    slices.push(slice);
    remaining = remaining.slice(slice.length);
  }

  return slices;
}

function textFontCanDraw(font: PDFFont, value: string) {
  try {
    font.encodeText(value);
    return value;
  } catch {
    let text = "";

    for (const character of value) {
      try {
        font.encodeText(character);
        text += character;
      } catch {
        text += " ";
      }
    }

    return text.trim() ? text : "";
  }
}

function canvasToJpeg(canvas: HTMLCanvasElement) {
  return new Promise<Uint8Array>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(
            new SourceDocumentError(
              "A Word page could not be saved as an image.",
            ),
          );
          return;
        }

        void blob.arrayBuffer().then(
          (buffer) => resolve(new Uint8Array(buffer)),
          () =>
            reject(
              new SourceDocumentError(
                "A Word page could not be saved as an image.",
              ),
            ),
        );
      },
      "image/jpeg",
      jpegQuality,
    );
  });
}

function cssPoints(value: string, fallbackPx: number) {
  const parsed = parseCssPoints(value);
  const points = parsed ?? (fallbackPx * 72) / 96;

  if (!Number.isFinite(points) || points < 36) {
    throw new SourceDocumentError("A Word page had no usable size.");
  }

  return Math.round(points * 100) / 100;
}

function parseCssPoints(value: string) {
  const match = /^([\d.]+)(pt|px|in|cm|mm)$/i.exec(value.trim());

  if (!match?.[1] || !match[2]) {
    return null;
  }

  const amount = Number(match[1]);

  switch (match[2].toLowerCase()) {
    case "pt":
      return amount;
    case "px":
      return (amount * 72) / 96;
    case "in":
      return amount * 72;
    case "cm":
      return (amount * 72) / 2.54;
    case "mm":
      return (amount * 72) / 25.4;
    default:
      return null;
  }
}

function copyBytes(bytes: Uint8Array) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

function decodeImages(host: HTMLElement) {
  return Promise.all(
    [...host.querySelectorAll("img")].map((image) =>
      image.decode().catch(() => undefined),
    ),
  );
}

function wait(duration: number) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, duration);
  });
}

function asLayoutError(error: unknown) {
  if (error instanceof SourceDocumentError) {
    return error;
  }

  const detail = error instanceof Error ? error.message.trim() : "";
  const safe =
    detail.length > 0 && detail.length < 180 && !detail.includes("<")
      ? detail
      : "This Word file could not be drawn.";

  return new SourceDocumentError(safe);
}
