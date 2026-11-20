import { PDFDocument } from "pdf-lib";
import config from "@/config/office-runtime.json";
import {
  assertOutputBudget,
  getResourceLimits,
} from "@/lib/performance/resource-limits";
import { throwIfAborted } from "@/lib/performance/job-queue";
import { SourceDocumentError } from "./read-source";

export type OfficeKind = "docx" | "pptx" | "xlsx";
export type LayoutOptions = {
  signal?: AbortSignal;
  onProgress?: (message: string) => void;
  fonts?: readonly File[];
};

export function canRenderOfficeLayout() {
  return (
    typeof Worker !== "undefined" &&
    globalThis.crossOriginIsolated === true &&
    typeof SharedArrayBuffer !== "undefined" &&
    typeof WebAssembly !== "undefined" &&
    typeof WebAssembly.compileStreaming === "function" &&
    typeof TransformStream !== "undefined" &&
    typeof DecompressionStream !== "undefined"
  );
}

const base = `/office-engine/${config.version}-${config.revision}/`;
const fontLimit = 32 * 1024 * 1024;

async function readFonts(files: readonly File[], signal?: AbortSignal) {
  if (
    files.length > 8 ||
    files.reduce((n, file) => n + file.size, 0) > fontLimit
  )
    throw new SourceDocumentError(
      "Choose up to eight font files, no more than 32 MB in total.",
    );
  const fonts: { filename: string; data: Uint8Array<ArrayBuffer> }[] = [];
  for (const file of files) {
    throwIfAborted(signal);
    const data = new Uint8Array(await file.arrayBuffer());
    const signature =
      data.length >= 4 ? new DataView(data.buffer).getUint32(0) : 0;
    if (signature !== 0x00010000 && signature !== 0x4f54544f)
      throw new SourceDocumentError(
        "A selected font is not a TrueType or OpenType font. Choose a .ttf or .otf file.",
      );
    fonts.push({
      filename: `user-${fonts.length}.${signature === 0x4f54544f ? "otf" : "ttf"}`,
      data,
    });
  }
  try {
    const response = await fetch("/form-fonts/NotoSansDevanagari-Regular.ttf", {
      signal,
      credentials: "omit",
      redirect: "error",
    });
    if (!response.ok) throw new Error();
    fonts.push({
      filename: "NotoSansDevanagari-Regular.ttf",
      data: new Uint8Array(await response.arrayBuffer()),
    });
  } catch {
    throwIfAborted(signal);
    throw new SourceDocumentError(
      "The local Office fonts could not be loaded. Reconnect or prepare offline assets and try again.",
    );
  }
  return fonts;
}

export async function renderOfficeLayout(
  bytes: Uint8Array,
  kind: OfficeKind,
  options: LayoutOptions = {},
) {
  const { signal, onProgress } = options;
  throwIfAborted(signal);
  if (!canRenderOfficeLayout())
    throw new SourceDocumentError(
      "Layout conversion is unavailable in this browser. Open the app over HTTPS in a current browser, or select lightweight conversion.",
    );
  onProgress?.("Loading the local Office renderer…");
  const fonts = await readFonts(options.fonts ?? [], signal);
  throwIfAborted(signal);
  const worker = new Worker(base + "worker.js", { name: "office-pdf" });
  const output = await new Promise<Uint8Array<ArrayBuffer>>(
    (resolve, reject) => {
      let phase: "assets" | "initializing" | "exporting" = "assets";
      let settled = false;
      let timer: ReturnType<typeof setTimeout>;
      const stop = (terminate = true) => {
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener("abort", cancel);
        if (terminate) worker.terminate();
      };
      const fail = (message: string) => {
        stop();
        reject(new SourceDocumentError(message));
      };
      const cancel = () => {
        settled = true;
        clearTimeout(timer);
        const finish = (terminate = true) => {
          stop(terminate);
          reject(new DOMException("Conversion cancelled.", "AbortError"));
        };
        // Let the worker abort active downloads and close its thread tree.
        // A synchronous native export can only be interrupted by termination.
        const requestClose = () => {
          clearTimeout(timer);
          timer = setTimeout(finish, phase === "exporting" ? 1000 : 5000);
          try {
            worker.postMessage({ type: "cancel" });
          } catch {
            finish();
          }
        };
        worker.onmessage = ({ data }) => {
          if (data.type === "cancelled") finish(false);
          else if (
            data.type === "ready" ||
            data.type === "error" ||
            data.type === "asset-error"
          )
            requestClose();
        };
        worker.onerror = (event) => {
          event.preventDefault();
          finish();
        };
        worker.onmessageerror = () => finish();
        if (phase === "initializing") timer = setTimeout(finish, 30_000);
        else requestClose();
      };
      const timeLimit = () => {
        clearTimeout(timer);
        timer = setTimeout(
          () =>
            fail(
              "The local Office renderer took too long. Try a smaller file, close other tabs, or select lightweight conversion.",
            ),
          180_000,
        );
      };
      const unavailable = () =>
        fail(
          "The Office renderer could not start. Check your connection or offline Office package, or select lightweight conversion.",
        );
      worker.onerror = (event) => {
        event.preventDefault();
        unavailable();
      };
      worker.onmessageerror = unavailable;
      worker.onmessage = ({ data }) => {
        if (settled) return;
        try {
          if (data.type === "loaded") {
            phase = "initializing";
            worker.postMessage(
              {
                id: 1,
                type: "init",
                sofficeJs: base + "soffice.js",
                sofficeWasm: base + "soffice.wasm.gz",
                sofficeData: base + "soffice.data.gz",
                sofficeWorkerJs: base + "soffice.worker.js",
                fonts,
              },
              fonts.map((f) => f.data.buffer),
            );
          } else if (data.type === "asset-progress" && phase === "assets") {
            timeLimit();
            onProgress?.(
              `Loading Office tools… ${Math.round(data.bytes / 1_000_000)} MB read`,
            );
          } else if (
            data.id === 1 &&
            data.type === "progress" &&
            data.progress?.phase === "filesystem"
          ) {
            timeLimit();
            onProgress?.("Starting the Office renderer…");
          } else if (data.id === 1 && data.type === "ready") {
            phase = "exporting";
            timeLimit();
            onProgress?.("Converting the document with its print layout…");
            const input = bytes.slice();
            worker.postMessage(
              {
                id: 2,
                type: "convert",
                inputData: input,
                inputExt: kind,
                outputFormat: "pdf",
              },
              [input.buffer],
            );
          } else if (
            data.id === 2 &&
            data.type === "result" &&
            data.data instanceof Uint8Array
          ) {
            stop();
            resolve(data.data);
          } else if (data.type === "error" || data.type === "asset-error") {
            if (phase !== "exporting") unavailable();
            else
              fail(
                "The Office renderer could not export this document. Open and resave it in its original app, or choose lightweight conversion.",
              );
          }
        } catch {
          unavailable();
        }
      };
      timeLimit();
      signal?.addEventListener("abort", cancel, { once: true });
    },
  );
  throwIfAborted(signal);
  assertOutputBudget(output.byteLength);
  const pdf = await PDFDocument.load(output, { updateMetadata: false });
  const pageCount = pdf.getPageCount();
  if (pageCount < 1 || pageCount > getResourceLimits().maxPages)
    throw new SourceDocumentError(
      "This document has no printable pages or exceeds the local page limit. Check its print settings or split the file.",
    );
  throwIfAborted(signal);
  return {
    bytes: output,
    pageCount,
    replacedCharacters: 0,
    warnings: [] as string[],
  };
}
