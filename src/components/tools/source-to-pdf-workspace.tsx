"use client";
import { useLocalOperation } from "@/hooks/use-local-operation";
import { LocalJobControls } from "@/components/tools/local-job-controls";

import { WorkspaceOptions } from "@/components/tools/workspace-panels";

import {
  useCallback,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { PdfViewer } from "@/components/pdf/pdf-viewer";
import { PrivacyNotice } from "@/components/pdf/privacy-notice";
import { DownloadResultCard } from "@/components/tools/download-result-card";
import { MobileActionBar } from "@/components/tools/mobile-action-bar";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { ProgressIndicator } from "@/components/ui/progress-indicator";
import {
  convertSourceToPdf,
  isOfficeKind,
  lightweightFidelity,
  sourceFidelity,
  sourceKindForTool,
} from "@/lib/convert/source-to-pdf";
import { createDownload } from "@/lib/files/create-download";
import { createOutputName } from "@/lib/files/create-output-name";
import { SourceDocumentError } from "@/lib/convert/read-source";
import { canRenderOfficeLayout } from "@/lib/convert/office-layout";
import { ResourceLimitError } from "@/lib/performance/resource-limits";

const subscribeCapability = () => () => {};

export function SourceToPdfWorkspace({ slug }: { slug: string }) {
  const kind = sourceKindForTool(slug) ?? "docx";
  const [mode, setMode] = useState<"layout" | "lightweight">("layout");
  const [fonts, setFonts] = useState<File[]>([]);
  const [showFonts, setShowFonts] = useState(false);
  const supported = useSyncExternalStore(
    subscribeCapability,
    canRenderOfficeLayout,
    () => true,
  );
  const office = isOfficeKind(kind);
  const modeGroup = useId();
  const fidelity =
    office && mode === "lightweight"
      ? lightweightFidelity[kind]
      : sourceFidelity[kind];
  const [files, setFiles] = useState<LocalUploadedFile[]>([]);
  const [clearSignal, setClearSignal] = useState(0);
  const [status, setStatus] = useState<
    "idle" | "processing" | "success" | "error"
  >("idle");
  const [message, setMessage] = useState("Ready");
  const [output, setOutput] = useState<{
    bytes: Uint8Array;
    filename: string;
    pageCount: number;
    replacedCharacters: number;
    warnings: string[];
  } | null>(null);
  const previewFile = useMemo(() => {
    if (!office || !output) {
      return null;
    }

    const buffer = new ArrayBuffer(output.bytes.byteLength);
    new Uint8Array(buffer).set(output.bytes);
    return new File([buffer], output.filename, { type: "application/pdf" });
  }, [office, output]);
  const selectedFile = files[0];
  const job = useLocalOperation(selectedFile);
  const canConvert =
    Boolean(selectedFile) &&
    status !== "processing" &&
    !job.busy &&
    (!office || mode !== "layout" || supported);
  const handleFilesChange = useCallback((nextFiles: LocalUploadedFile[]) => {
    setFiles(nextFiles);
    setOutput(null);
    setStatus("idle");
    setMessage("Ready");
  }, []);

  async function createPdf() {
    if (!selectedFile) {
      return;
    }

    setStatus("processing");
    setMessage("Reading the file in this tab");
    setOutput(null);

    try {
      const result = await job.run(
        [selectedFile.file],
        "conversion",
        async ({ signal, checkpoint }) => {
          const bytes = new Uint8Array(await selectedFile.file.arrayBuffer());
          await checkpoint();
          return convertSourceToPdf(bytes, kind, {
            mode,
            fonts,
            signal,
            onProgress: setMessage,
          });
        },
      );
      if (!result) {
        setStatus("idle");
        return;
      }
      setOutput({
        bytes: result.bytes,
        filename: createOutputName(selectedFile.file.name, {
          extension: ".pdf",
          suffix: "pdf",
        }),
        pageCount: result.pageCount,
        replacedCharacters: result.replacedCharacters,
        warnings: result.warnings,
      });
      setStatus("success");
      setMessage("PDF ready");
    } catch (error) {
      setStatus("error");
      setMessage(
        error instanceof SourceDocumentError ||
          error instanceof ResourceLimitError
          ? error.message
          : "This file could not be converted.",
      );
    }
  }

  function downloadPdf() {
    if (!output) {
      return;
    }

    createDownload(previewFile ?? output.bytes, { filename: output.filename });
  }

  return (
    <div className="pb-24 md:pb-0">
      <LocalJobControls job={job} onRetry={() => void createPdf()} />
      <FileUploader
        acceptedTypes={[kind]}
        clearSignal={clearSignal}
        onFilesChange={handleFilesChange}
      />
      <WorkspaceOptions>
        <section className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          {office && (
            <fieldset disabled={job.busy} className="mb-4 space-y-2">
              <legend className="mb-1 font-semibold">PDF output</legend>
              <label className="flex min-h-8 items-center gap-2 text-sm">
                <input
                  type="radio"
                  name={modeGroup}
                  checked={mode === "layout"}
                  onChange={() => {
                    setMode("layout");
                    setOutput(null);
                    setStatus("idle");
                  }}
                />
                Preserve document layout
              </label>
              <label className="flex min-h-8 items-center gap-2 text-sm">
                <input
                  type="radio"
                  name={modeGroup}
                  checked={mode === "lightweight"}
                  onChange={() => {
                    setMode("lightweight");
                    setOutput(null);
                    setStatus("idle");
                  }}
                />
                Lightweight conversion
              </label>
              {mode === "layout" && (
                <>
                  <p className="text-sm leading-6">
                    The first conversion loads about 80 MB of tools. Your file
                    stays on this device. On a low-memory device, choose
                    lightweight conversion. Preview the PDF before downloading.
                  </p>
                  {!supported && (
                    <p role="status" className="text-sm font-semibold">
                      Layout conversion needs an up-to-date browser on HTTPS or
                      localhost. Select lightweight conversion if it is
                      unavailable here.
                    </p>
                  )}
                  <button
                    type="button"
                    aria-expanded={showFonts}
                    className="min-h-8 text-sm font-semibold underline"
                    onClick={() => setShowFonts(!showFonts)}
                  >
                    Use my document fonts
                    {fonts.length ? ` (${fonts.length})` : ""}
                  </button>
                  {showFonts && (
                    <label className="block text-sm">
                      Optional fonts (.ttf or .otf)
                      <input
                        className="my-2 block max-w-full"
                        type="file"
                        accept=".ttf,.otf"
                        multiple
                        onChange={(event) => {
                          setFonts(Array.from(event.target.files ?? []));
                          setOutput(null);
                          setStatus("idle");
                        }}
                      />
                      Add the original regular, bold or italic faces if the
                      preview shows a substitute. Up to eight files, 32 MB
                      total.
                    </label>
                  )}
                </>
              )}
            </fieldset>
          )}
          <p className="text-xs font-bold tracking-wide text-amber-800 uppercase">
            Fidelity
          </p>
          <h2 className="mt-1 text-lg font-black text-zinc-950">
            {fidelity.label}
          </h2>
          <p className="mt-2 text-sm leading-6 text-zinc-700">
            {fidelity.detail}
          </p>
        </section>
      </WorkspaceOptions>
      {status === "processing" ? (
        <ProgressIndicator className="mt-5" label={message} />
      ) : null}
      {status === "error" ? (
        <div className="mt-5">
          <ErrorState description={message} title="Conversion failed" />
        </div>
      ) : null}
      {output ? (
        <div className="mt-5">
          {output.warnings.length > 0 ? (
            <section
              className="rounded-xl border border-amber-300 bg-amber-50 p-4"
              aria-labelledby="conversion-warnings-title"
            >
              <h2
                className="text-sm font-bold text-amber-950"
                id="conversion-warnings-title"
              >
                Check these details before downloading
              </h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-amber-950">
                {output.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </section>
          ) : null}
          {previewFile ? <PdfViewer file={previewFile} /> : null}
          <div className="mt-6">
            <DownloadResultCard
              description={describeOutput(output)}
              downloadLabel="Download PDF"
              onDownload={downloadPdf}
              onProcessAnother={() => {
                setFonts([]);
                setShowFonts(false);
                setOutput(null);
                setStatus("idle");
                setClearSignal((current) => current + 1);
              }}
              title="Your PDF is ready"
            />
          </div>
        </div>
      ) : null}
      <div className="mt-5 hidden justify-end md:flex">
        <Button
          disabled={!canConvert}
          onClick={() => void createPdf()}
          type="button"
        >
          Create PDF
        </Button>
      </div>
      <div className="mt-4">
        <PrivacyNotice />
      </div>
      <MobileActionBar
        disabled={!canConvert}
        label="Create PDF"
        onClick={() => void createPdf()}
      />
    </div>
  );
}

function describeOutput(output: {
  pageCount: number;
  replacedCharacters: number;
}) {
  const pages = `${output.pageCount} page${output.pageCount === 1 ? "" : "s"}.`;

  if (output.replacedCharacters === 0) {
    return pages;
  }

  return `${pages} ${output.replacedCharacters} character${output.replacedCharacters === 1 ? "" : "s"} ${output.replacedCharacters === 1 ? "was" : "were"} replaced with ? because the PDF font has no glyph for them.`;
}
