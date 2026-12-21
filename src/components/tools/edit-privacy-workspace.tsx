"use client";
import { useLocalOperation } from "@/hooks/use-local-operation";
import { LocalJobControls } from "@/components/tools/local-job-controls";

import { Copy } from "lucide-react";
import { useCallback, useState } from "react";

import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { PdfViewer } from "@/components/pdf/pdf-viewer";
import { PrivacyNotice } from "@/components/pdf/privacy-notice";
import { DownloadResultCard } from "@/components/tools/download-result-card";
import { MobileActionBar } from "@/components/tools/mobile-action-bar";
import { ProcessingCard } from "@/components/tools/processing-card";
import { WorkspaceOptions } from "@/components/tools/workspace-panels";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import type { ToolDefinition } from "@/config/tools";
import { createDownload } from "@/lib/files/create-download";
import {
  formatBatesLabel,
  validateBatesSettings,
} from "@/lib/pdf/bates-numbering";
import type {
  PdfEditOptions,
  PdfPageSelection,
  TextPosition,
} from "@/lib/pdf/edit-pdf";
import { extractTextFromPdf } from "@/lib/pdf/extract-text";
import { readPdfMetadata, type PdfMetadata } from "@/lib/pdf/metadata";
import { usePdfWorkerProcessor } from "@/hooks/use-pdf-worker-processor";

type LocalStatus = "idle" | "processing" | "success" | "error";
type NumberFormat = "page" | "page-of-total" | "bates";

export function EditPrivacyWorkspace({ tool }: { tool: ToolDefinition }) {
  const [files, setFiles] = useState<LocalUploadedFile[]>([]);
  const [clearSignal, setClearSignal] = useState(0);
  const [selectionMode, setSelectionMode] = useState<"all" | "custom">("all");
  const [ranges, setRanges] = useState("");
  const [rotation, setRotation] = useState(90);
  const [watermarkText, setWatermarkText] = useState("Confidential");
  const [opacity, setOpacity] = useState(0.25);
  const [watermarkRotation, setWatermarkRotation] = useState(-35);
  const [position, setPosition] = useState<TextPosition>("center");
  const [startNumber, setStartNumber] = useState(1);
  const [numberFormat, setNumberFormat] = useState<NumberFormat>("page");
  const [batesPrefix, setBatesPrefix] = useState("CASE-");
  const [batesWidth, setBatesWidth] = useState(4);
  const [headerText, setHeaderText] = useState("");
  const [footerText, setFooterText] = useState("");
  const [ocrEmptyPages, setOcrEmptyPages] = useState(true);
  const [localStatus, setLocalStatus] = useState<LocalStatus>("idle");
  const [localMessage, setLocalMessage] = useState("Ready");
  const [metadata, setMetadata] = useState<PdfMetadata | null>(null);
  const [extractedText, setExtractedText] = useState("");
  const { cancel, reset, retry, start, state } = usePdfWorkerProcessor();
  const selectedFile = files[0];
  const job = useLocalOperation(selectedFile);
  const isBusy = state.status === "processing" || localStatus === "processing";
  const numberError =
    tool.slug === "add-page-numbers"
      ? getNumberError(
          startNumber,
          numberFormat,
          batesPrefix,
          batesWidth,
          files,
        )
      : null;
  const canRun = Boolean(selectedFile && !isBusy && !numberError);

  const handleFilesChange = useCallback(
    (nextFiles: LocalUploadedFile[]) => {
      setFiles(nextFiles);
      if (tool.slug === "add-page-numbers" && nextFiles.length > 1) {
        setNumberFormat("bates");
      }
      setMetadata(null);
      setExtractedText("");
      setLocalStatus("idle");
      setLocalMessage("Ready");
      reset();
    },
    [reset, tool.slug],
  );

  async function runTool() {
    if (!selectedFile) {
      return;
    }

    if (tool.slug === "view-metadata") {
      await viewMetadata(selectedFile);
      return;
    }

    if (tool.slug === "extract-text") {
      await extractText(selectedFile);
      return;
    }

    const editOptions = getEditOptions();

    if (!editOptions) {
      return;
    }

    void start(
      tool.slug === "add-page-numbers" ? files : [selectedFile],
      "edit-pdf",
      { editPdf: editOptions },
    );
  }

  async function viewMetadata(file: LocalUploadedFile) {
    setLocalStatus("processing");
    setLocalMessage("Reading metadata locally");

    try {
      const result = await job.run([file.file], "pdf", () =>
        readPdfMetadata(file.file),
      );
      if (!result) {
        setLocalStatus("idle");
        return;
      }
      setMetadata(result);
      setLocalStatus("success");
      setLocalMessage("Metadata is ready.");
    } catch {
      setLocalStatus("error");
      setLocalMessage("PDFForge could not read this PDF metadata.");
    }
  }

  async function extractText(file: LocalUploadedFile) {
    setLocalStatus("processing");
    setLocalMessage("Extracting text locally");

    try {
      const text = await job.run(
        [file.file],
        ocrEmptyPages ? "ocr" : "pdf",
        ({ signal, report }) =>
          extractTextFromPdf(file.file, {
            signal,
            onProgress: report,
            ocrEmptyPages,
            ranges: ranges.trim() || undefined,
          }),
      );
      if (text === undefined) {
        setLocalStatus("idle");
        return;
      }
      setExtractedText(text || "No selectable text was found in these pages.");
      setLocalStatus("success");
      setLocalMessage("Text extraction is ready.");
    } catch (error) {
      setLocalStatus("error");
      setLocalMessage(
        error instanceof Error
          ? error.message
          : "PDFForge could not extract text from this PDF.",
      );
    }
  }

  function getEditOptions(): PdfEditOptions | null {
    const selection = getSelection();

    switch (tool.slug) {
      case "rotate-pdf":
        return { degrees: rotation, selection, type: "rotate" };
      case "add-watermark":
        return {
          opacity,
          position,
          rotation: watermarkRotation,
          text: watermarkText,
          type: "watermark",
        };
      case "add-page-numbers":
        return {
          format: numberFormat,
          padWidth: numberFormat === "bates" ? batesWidth : undefined,
          position,
          prefix: numberFormat === "bates" ? batesPrefix : undefined,
          startNumber,
          type: "page-numbers",
        };
      case "add-headers-footers":
        return { footerText, headerText, type: "header-footer" };
      case "remove-metadata":
        return { type: "remove-metadata" };
      default:
        return null;
    }
  }

  function getSelection(): PdfPageSelection {
    return selectionMode === "custom"
      ? { mode: "custom", ranges }
      : { mode: "all" };
  }

  function downloadEditedPdf() {
    if (!state.result?.outputBytes) {
      return;
    }

    createDownload(
      new Blob([state.result.outputBytes], {
        type: state.result.outputMimeType ?? "application/pdf",
      }),
      {
        filename: state.result.filename,
      },
    );
  }

  function downloadText() {
    createDownload(new Blob([extractedText], { type: "text/plain" }), {
      filename: `${selectedFile?.file.name.replace(/\.pdf$/i, "") || "document"}-text.txt`,
    });
  }

  async function copyText() {
    await navigator.clipboard?.writeText(extractedText);
  }

  function processAnother() {
    reset();
    setMetadata(null);
    setExtractedText("");
    setLocalStatus("idle");
    setRanges("");
    setClearSignal((signal) => signal + 1);
  }

  return (
    <div className="pb-24 md:pb-0">
      <LocalJobControls job={job} onRetry={() => void runTool()} />
      <FileUploader
        acceptedTypes={["pdf"]}
        handoffTool={tool.slug}
        allowReorder={tool.slug === "add-page-numbers"}
        clearSignal={clearSignal}
        multiple={tool.slug === "add-page-numbers"}
        onFilesChange={handleFilesChange}
      />

      {tool.slug === "add-page-numbers" && files.length > 1 ? (
        <p className="mt-3 text-sm text-zinc-600">
          PDFs are numbered in the order shown above. Use the arrows to change
          the order. Each PDF remains separate in the downloaded ZIP.
        </p>
      ) : null}

      {selectedFile ? (
        <WorkspaceOptions>
          <section className="mt-6 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-black">Tool settings</h2>
            <PhaseNineSettings
              batesPrefix={batesPrefix}
              batesWidth={batesWidth}
              footerText={footerText}
              headerText={headerText}
              numberFormat={numberFormat}
              ocrEmptyPages={ocrEmptyPages}
              opacity={opacity}
              position={position}
              ranges={ranges}
              rotation={rotation}
              selectionMode={selectionMode}
              setFooterText={setFooterText}
              setBatesPrefix={setBatesPrefix}
              setBatesWidth={setBatesWidth}
              setHeaderText={setHeaderText}
              setNumberFormat={setNumberFormat}
              setOcrEmptyPages={setOcrEmptyPages}
              setOpacity={setOpacity}
              setPosition={setPosition}
              setRanges={setRanges}
              setRotation={setRotation}
              setSelectionMode={setSelectionMode}
              setStartNumber={setStartNumber}
              setWatermarkRotation={setWatermarkRotation}
              setWatermarkText={setWatermarkText}
              startNumber={startNumber}
              toolSlug={tool.slug}
              watermarkRotation={watermarkRotation}
              watermarkText={watermarkText}
            />
            {numberError ? (
              <p
                className="mt-3 text-sm font-semibold text-red-700"
                role="alert"
              >
                {numberError}
              </p>
            ) : null}
            {tool.slug === "add-page-numbers" &&
            numberFormat === "bates" &&
            !numberError ? (
              <BatesPreview
                files={files}
                prefix={batesPrefix}
                width={batesWidth}
                startNumber={startNumber}
              />
            ) : null}
            <div className="mt-5 hidden justify-end md:flex">
              <Button disabled={!canRun} onClick={runTool} type="button">
                {getActionLabel(tool.slug)}
              </Button>
            </div>
          </section>
        </WorkspaceOptions>
      ) : null}

      {state.status !== "idle" && state.status !== "success" ? (
        <div className="mt-8">
          <ProcessingCard
            onCancel={cancel}
            onRetry={retry}
            onReset={reset}
            state={state}
          />
        </div>
      ) : null}

      {state.status === "success" && state.result?.outputBytes ? (
        <div className="mt-8">
          <DownloadResultCard
            result={state.result}
            description={
              tool.slug === "add-page-numbers"
                ? `${state.result.totalPages} pages numbered across ${state.result.fileCount} ${state.result.fileCount === 1 ? "PDF" : "PDFs"} locally.`
                : `${state.result.totalPages} pages processed locally.`
            }
            downloadLabel={
              state.result.outputMimeType === "application/zip"
                ? "Download numbered PDFs (ZIP)"
                : "Download PDF"
            }
            onDownload={downloadEditedPdf}
            onProcessAnother={processAnother}
            title="Your PDF is ready"
          />
        </div>
      ) : null}

      {localStatus === "processing" ? (
        <p
          className="mt-6 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm font-semibold text-zinc-700"
          role="status"
        >
          {localMessage}
        </p>
      ) : null}

      {localStatus === "error" ? (
        <div className="mt-8">
          <ErrorState description={localMessage} title="Tool failed" />
        </div>
      ) : null}

      {metadata ? <MetadataResult metadata={metadata} /> : null}
      {extractedText ? (
        <section className="mt-8 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <h2 className="text-2xl font-bold">Extracted text</h2>
          <p className="mt-2 text-sm text-zinc-600">
            Text extraction reads selectable text only. Scanned pages need OCR
            in a later phase.
          </p>
          <textarea
            className="mt-4 min-h-64 w-full rounded-xl border border-zinc-300 p-3 text-sm"
            readOnly
            value={extractedText}
          />
          <div className="mt-4 flex flex-wrap gap-3">
            <Button onClick={copyText} type="button" variant="secondary">
              <Copy aria-hidden="true" className="size-4" />
              Copy text
            </Button>
            <Button onClick={downloadText} type="button">
              Download text
            </Button>
            <Button onClick={processAnother} type="button" variant="secondary">
              Process another
            </Button>
          </div>
        </section>
      ) : null}

      {selectedFile ? <PdfViewer file={selectedFile.file} /> : null}
      <div className="mt-7">
        <PrivacyNotice />
      </div>
      <MobileActionBar
        disabled={!canRun}
        label={getActionLabel(tool.slug)}
        onClick={runTool}
      />
    </div>
  );
}

type SettingsProps = {
  batesPrefix: string;
  batesWidth: number;
  footerText: string;
  headerText: string;
  numberFormat: NumberFormat;
  ocrEmptyPages: boolean;
  opacity: number;
  position: TextPosition;
  ranges: string;
  rotation: number;
  selectionMode: "all" | "custom";
  setBatesPrefix: (value: string) => void;
  setBatesWidth: (value: number) => void;
  setFooterText: (value: string) => void;
  setHeaderText: (value: string) => void;
  setNumberFormat: (value: NumberFormat) => void;
  setOcrEmptyPages: (value: boolean) => void;
  setOpacity: (value: number) => void;
  setPosition: (value: TextPosition) => void;
  setRanges: (value: string) => void;
  setRotation: (value: number) => void;
  setSelectionMode: (value: "all" | "custom") => void;
  setStartNumber: (value: number) => void;
  setWatermarkRotation: (value: number) => void;
  setWatermarkText: (value: string) => void;
  startNumber: number;
  toolSlug: string;
  watermarkRotation: number;
  watermarkText: string;
};

function PhaseNineSettings(props: SettingsProps) {
  if (
    props.toolSlug === "view-metadata" ||
    props.toolSlug === "remove-metadata"
  ) {
    return (
      <p className="mt-3 text-sm leading-6 text-zinc-600">
        Common PDF metadata fields will be read locally. Metadata cleaning does
        not remove visible document content.
      </p>
    );
  }

  if (props.toolSlug === "extract-text") {
    return (
      <div className="mt-4 space-y-4">
        <label className="block text-sm font-bold text-zinc-950">
          Pages to extract
          <input
            className="mt-2 min-h-11 w-full rounded-lg border border-zinc-300 px-3 text-sm outline-none focus:border-red-600 focus:ring-2 focus:ring-red-100"
            onChange={(event) => props.setRanges(event.target.value)}
            placeholder="Leave blank for all pages, or use 1-3, 5"
            type="text"
            value={props.ranges}
          />
        </label>
        <label className="flex min-h-14 items-center gap-3 rounded-xl border border-zinc-200 p-4 text-sm font-bold">
          <input
            checked={props.ocrEmptyPages}
            className="size-4 accent-red-600"
            onChange={(event) => props.setOcrEmptyPages(event.target.checked)}
            type="checkbox"
          />
          OCR pages with no selectable text
        </label>
      </div>
    );
  }

  return (
    <div className="mt-4 grid gap-4">
      {props.toolSlug === "rotate-pdf" ? (
        <>
          <PageSelectionControls
            ranges={props.ranges}
            selectionMode={props.selectionMode}
            setRanges={props.setRanges}
            setSelectionMode={props.setSelectionMode}
          />
          <label className="block text-sm font-bold text-zinc-950">
            Rotation
            <select
              className="mt-2 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm"
              onChange={(event) =>
                props.setRotation(Number(event.target.value))
              }
              value={props.rotation}
            >
              <option value={90}>90 degrees</option>
              <option value={180}>180 degrees</option>
              <option value={270}>270 degrees</option>
            </select>
          </label>
        </>
      ) : null}

      {props.toolSlug === "add-watermark" ? (
        <>
          <TextInput
            label="Watermark text"
            onChange={props.setWatermarkText}
            value={props.watermarkText}
          />
          <PositionSelect onChange={props.setPosition} value={props.position} />
          <label className="block text-sm font-bold text-zinc-950">
            Opacity: {Math.round(props.opacity * 100)}%
            <input
              className="mt-3 w-full accent-red-600"
              max={1}
              min={0.05}
              onChange={(event) => props.setOpacity(Number(event.target.value))}
              step={0.05}
              type="range"
              value={props.opacity}
            />
          </label>
          <label className="block text-sm font-bold text-zinc-950">
            Rotation
            <select
              className="mt-2 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm"
              onChange={(event) =>
                props.setWatermarkRotation(Number(event.target.value))
              }
              value={props.watermarkRotation}
            >
              <option value={-45}>-45 degrees</option>
              <option value={-35}>-35 degrees</option>
              <option value={0}>0 degrees</option>
              <option value={45}>45 degrees</option>
            </select>
          </label>
        </>
      ) : null}

      {props.toolSlug === "add-page-numbers" ? (
        <>
          <PositionSelect onChange={props.setPosition} value={props.position} />
          <label className="block text-sm font-bold text-zinc-950">
            Format
            <select
              className="mt-2 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm"
              onChange={(event) =>
                props.setNumberFormat(event.target.value as NumberFormat)
              }
              value={props.numberFormat}
            >
              <option value="page">Page number only</option>
              <option value="page-of-total">Page of total</option>
              <option value="bates">Continuous Bates numbering</option>
            </select>
          </label>
          <label className="block text-sm font-bold text-zinc-950">
            Starting number
            <input
              className="mt-2 min-h-11 w-full rounded-lg border border-zinc-300 px-3 text-sm"
              min={1}
              onChange={(event) =>
                props.setStartNumber(Number(event.target.value))
              }
              type="number"
              value={props.startNumber}
            />
          </label>
          {props.numberFormat === "bates" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-bold text-zinc-950">
                Prefix
                <input
                  className="mt-2 min-h-11 w-full rounded-lg border border-zinc-300 px-3 text-sm"
                  maxLength={24}
                  onChange={(event) => props.setBatesPrefix(event.target.value)}
                  placeholder="CASE-"
                  type="text"
                  value={props.batesPrefix}
                />
              </label>
              <label className="block text-sm font-bold text-zinc-950">
                Minimum digits
                <input
                  className="mt-2 min-h-11 w-full rounded-lg border border-zinc-300 px-3 text-sm"
                  max={12}
                  min={1}
                  onChange={(event) =>
                    props.setBatesWidth(Number(event.target.value))
                  }
                  type="number"
                  value={props.batesWidth}
                />
              </label>
            </div>
          ) : null}
        </>
      ) : null}

      {props.toolSlug === "add-headers-footers" ? (
        <>
          <TextInput
            label="Header text"
            onChange={props.setHeaderText}
            value={props.headerText}
          />
          <TextInput
            label="Footer text"
            onChange={props.setFooterText}
            value={props.footerText}
          />
        </>
      ) : null}
    </div>
  );
}

function getNumberError(
  startNumber: number,
  format: NumberFormat,
  prefix: string,
  width: number,
  files: LocalUploadedFile[],
) {
  if (files.length > 1 && format !== "bates") {
    return "Choose continuous Bates numbering for multiple PDFs.";
  }
  try {
    validateBatesSettings({
      prefix: format === "bates" ? prefix : "",
      padWidth: format === "bates" ? width : 4,
      startNumber,
    });
    const totalPages = files.reduce(
      (sum, file) => sum + (file.pageCount ?? 0),
      0,
    );
    if (totalPages > 0) {
      formatBatesLabel(
        { prefix: "", padWidth: 1, startNumber },
        totalPages - 1,
      );
    }
  } catch (error) {
    return error instanceof Error
      ? error.message
      : "Check the numbering settings.";
  }
  return null;
}

function BatesPreview({
  files,
  prefix,
  startNumber,
  width,
}: {
  files: LocalUploadedFile[];
  prefix: string;
  startNumber: number;
  width: number;
}) {
  const pageCountsKnown = files.every(
    (entry) => typeof entry.pageCount === "number" && entry.pageCount > 0,
  );
  const rows = files.map((entry, index) => {
    if (!pageCountsKnown)
      return {
        id: entry.id,
        name: entry.file.name,
        range: "Sequence calculated when processing",
      };
    const pageOffset = files
      .slice(0, index)
      .reduce((sum, file) => sum + file.pageCount!, 0);
    const first = formatBatesLabel(
      { prefix, padWidth: width, startNumber },
      pageOffset,
    );
    const count = entry.pageCount!;
    const last = formatBatesLabel(
      { prefix, padWidth: width, startNumber },
      pageOffset + count - 1,
    );
    return {
      id: entry.id,
      name: entry.file.name,
      range: count === 1 ? first : `${first} – ${last}`,
    };
  });

  return (
    <section
      aria-label="Bates sequence preview"
      className="mt-5 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm"
    >
      <h3 className="font-bold text-zinc-950">Sequence preview</h3>
      <p className="mt-1 text-zinc-600">
        Numbers continue across PDFs in the order shown above.
      </p>
      <ul className="mt-3 space-y-2">
        {rows.map((row) => (
          <li
            className="flex flex-wrap justify-between gap-x-4 gap-y-1"
            key={row.id}
          >
            <span className="min-w-0 break-all text-zinc-700">{row.name}</span>
            <span className="font-mono font-semibold text-zinc-950">
              {row.range}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PageSelectionControls({
  ranges,
  selectionMode,
  setRanges,
  setSelectionMode,
}: {
  ranges: string;
  selectionMode: "all" | "custom";
  setRanges: (value: string) => void;
  setSelectionMode: (value: "all" | "custom") => void;
}) {
  return (
    <div className="grid gap-3">
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">Choose pages</legend>
        <label className="flex min-h-14 items-center gap-3 rounded-xl border border-zinc-200 p-4 text-sm font-bold">
          <input
            checked={selectionMode === "all"}
            className="size-4 accent-red-600"
            name="edit-page-selection"
            onChange={() => setSelectionMode("all")}
            type="radio"
          />
          All pages
        </label>
        <label className="flex min-h-14 items-center gap-3 rounded-xl border border-zinc-200 p-4 text-sm font-bold">
          <input
            checked={selectionMode === "custom"}
            className="size-4 accent-red-600"
            name="edit-page-selection"
            onChange={() => setSelectionMode("custom")}
            type="radio"
          />
          Custom pages
        </label>
      </fieldset>
      {selectionMode === "custom" ? (
        <label className="block text-sm font-bold text-zinc-950">
          Page ranges
          <input
            className="mt-2 min-h-11 w-full rounded-lg border border-zinc-300 px-3 text-sm"
            onChange={(event) => setRanges(event.target.value)}
            placeholder="Example: 1-3, 5"
            type="text"
            value={ranges}
          />
        </label>
      ) : null}
    </div>
  );
}

function PositionSelect({
  onChange,
  value,
}: {
  onChange: (value: TextPosition) => void;
  value: TextPosition;
}) {
  return (
    <label className="block text-sm font-bold text-zinc-950">
      Position
      <select
        className="mt-2 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm"
        onChange={(event) => onChange(event.target.value as TextPosition)}
        value={value}
      >
        <option value="center">Center</option>
        <option value="top-left">Top left</option>
        <option value="top-right">Top right</option>
        <option value="bottom-left">Bottom left</option>
        <option value="bottom-right">Bottom right</option>
      </select>
    </label>
  );
}

function TextInput({
  label,
  onChange,
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  value: string;
}) {
  return (
    <label className="block text-sm font-bold text-zinc-950">
      {label}
      <input
        className="mt-2 min-h-11 w-full rounded-lg border border-zinc-300 px-3 text-sm"
        maxLength={120}
        onChange={(event) => onChange(event.target.value)}
        type="text"
        value={value}
      />
    </label>
  );
}

function MetadataResult({ metadata }: { metadata: PdfMetadata }) {
  const rows = [
    ["Title", metadata.title],
    ["Author", metadata.author],
    ["Subject", metadata.subject],
    ["Keywords", metadata.keywords],
    ["Creator", metadata.creator],
    ["Producer", metadata.producer],
    ["Created", metadata.creationDate],
    ["Modified", metadata.modificationDate],
    ["Pages", String(metadata.pageCount)],
  ];

  return (
    <section className="mt-8 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
      <h2 className="text-2xl font-bold">Metadata</h2>
      <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div className="rounded-xl bg-zinc-50 p-3" key={label}>
            <dt className="font-bold text-zinc-950">{label}</dt>
            <dd className="mt-1 break-words text-zinc-600">
              {value || "Not present"}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function getActionLabel(slug: string) {
  switch (slug) {
    case "view-metadata":
      return "View metadata";
    case "extract-text":
      return "Extract text";
    case "remove-metadata":
      return "Remove metadata";
    case "rotate-pdf":
      return "Rotate PDF";
    case "add-watermark":
      return "Add watermark";
    case "add-page-numbers":
      return "Add page numbers";
    case "add-headers-footers":
      return "Add headers and footers";
    default:
      return "Process PDF";
  }
}
