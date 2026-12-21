"use client";
import { useLocalOperation } from "@/hooks/use-local-operation";
import { LocalJobControls } from "@/components/tools/local-job-controls";

import { WorkspaceOptions } from "@/components/tools/workspace-panels";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";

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
import { createFileFingerprint } from "@/lib/files/validate-file";
import { SourceDocumentError } from "@/lib/convert/read-source";
import { canRenderOfficeLayout } from "@/lib/convert/office-layout";
import {
  checkOfficeFontBudget,
  fontKey,
  identifyOfficeFont,
} from "@/lib/convert/office-fonts";
import { getFilePreflight } from "@/lib/performance/preflight";
import { ResourceLimitError } from "@/lib/performance/resource-limits";

const subscribeCapability = () => () => {};

export function SourceToPdfWorkspace({ slug }: { slug: string }) {
  const kind = sourceKindForTool(slug) ?? "docx";
  const [mode, setMode] = useState<"layout" | "lightweight">("layout");
  const [fonts, setFonts] = useState<File[]>([]);
  const [showFonts, setShowFonts] = useState(false);
  const [fontLimitMessage, setFontLimitMessage] = useState("");
  const [checkedFonts, setCheckedFonts] = useState<{
    files: File[];
    names: Set<string>;
    unidentified?: boolean;
    error?: string;
  } | null>(null);
  const supported = useSyncExternalStore(
    subscribeCapability,
    canRenderOfficeLayout,
    () => true,
  );
  const office = isOfficeKind(kind);
  const modeGroup = useId();
  const pickerId = useId();
  const fontInput = useRef<HTMLInputElement>(null);
  const layout = office && mode === "layout";
  useEffect(() => {
    if (!layout || !fonts.length) return;
    let current = true;
    Promise.all(fonts.map(identifyOfficeFont)).then(
      (families) => {
        if (current)
          setCheckedFonts({
            files: fonts,
            names: new Set(families.flat().map(fontKey)),
            unidentified: families.some((names) => names.length === 0),
          });
      },
      (error: unknown) => {
        if (current)
          setCheckedFonts({
            files: fonts,
            names: new Set(),
            error:
              error instanceof SourceDocumentError
                ? error.message
                : "The selected fonts could not be read. Choose the files again.",
          });
      },
    );
    return () => {
      current = false;
    };
  }, [fonts, layout]);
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
  const report = selectedFile
    ? getFilePreflight(selectedFile.file)?.officeFonts
    : undefined;
  const verified =
    fonts.length && checkedFonts?.files === fonts ? checkedFonts : null;
  const checkingFonts = layout && fonts.length > 0 && !verified;
  const missing =
    report?.missing.filter((name) => !verified?.names.has(fontKey(name))) ?? [];
  const job = useLocalOperation(selectedFile);
  const canConvert =
    Boolean(selectedFile) &&
    status !== "processing" &&
    !job.busy &&
    (!layout || (supported && !checkingFonts && !verified?.error));
  const handleFilesChange = useCallback((nextFiles: LocalUploadedFile[]) => {
    setFiles(nextFiles);
    setOutput(null);
    setStatus("idle");
    setMessage("Ready");
  }, []);

  function updateFonts(next: File[]) {
    try {
      checkOfficeFontBudget(next);
    } catch (error) {
      if (error instanceof Error) setFontLimitMessage(error.message);
      return;
    }
    setFontLimitMessage("");
    setCheckedFonts(null);
    setFonts(next);
    setOutput(null);
    setStatus("idle");
  }

  async function createPdf() {
    if (!selectedFile || !canConvert) {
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
      <LocalJobControls
        job={job}
        onRetry={canConvert ? () => void createPdf() : undefined}
      />
      <FileUploader
        acceptedTypes={[kind]}
        handoffTool={slug}
        clearSignal={clearSignal}
        onFilesChange={handleFilesChange}
      />
      {layout && report && (
        <div className="mt-4 space-y-1 text-sm leading-6">
          <div aria-live="polite" aria-atomic="true">
            {checkingFonts ? (
              <p>Checking selected font families…</p>
            ) : missing.length ? (
              <>
                <h3 className="font-semibold text-amber-900">
                  Missing font families
                </h3>
                <ul
                  aria-label="Missing font families"
                  className="my-1 max-h-36 list-disc overflow-y-auto pl-5 break-words"
                >
                  {missing.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
                <p>
                  Add the original fonts or continue with substitutes.
                  Substitutes can change text wrapping and page breaks.
                </p>
              </>
            ) : report.complete &&
              !verified?.error &&
              !verified?.unidentified ? (
              <p>No missing font families found in the checked styles.</p>
            ) : null}
            {(!report.complete || verified?.unidentified) && (
              <p>
                Some font names could not be checked. Review the PDF preview
                before downloading.
              </p>
            )}
          </div>
          {!checkingFonts && missing.length > 0 && (
            <button
              className="min-h-11 font-semibold underline underline-offset-4"
              type="button"
              aria-controls={pickerId}
              disabled={job.busy}
              onClick={() => {
                flushSync(() => setShowFonts(true));
                fontInput.current?.focus();
              }}
            >
              Add missing fonts
            </button>
          )}
        </div>
      )}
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
                    aria-controls={pickerId}
                    className="min-h-8 text-sm font-semibold underline"
                    onClick={() => setShowFonts(!showFonts)}
                  >
                    Use my document fonts
                    {fonts.length ? ` (${fonts.length})` : ""}
                  </button>
                  {showFonts && (
                    <div id={pickerId} className="text-sm">
                      <label className="block">
                        Optional fonts (.ttf or .otf)
                        <input
                          ref={fontInput}
                          className="my-2 block max-w-full"
                          type="file"
                          accept=".ttf,.otf"
                          multiple
                          onChange={(event) => {
                            const added = Array.from(event.target.files ?? []);
                            event.target.value = "";
                            if (!added.length) return;
                            const unique = new Map(
                              [...fonts, ...added].map((file) => [
                                createFileFingerprint(file),
                                file,
                              ]),
                            );
                            updateFonts([...unique.values()]);
                          }}
                        />
                        Include the regular, bold and italic faces your document
                        uses. Up to eight files, 32 MB total.
                      </label>
                      {fonts.length > 0 && (
                        <ul className="mt-2">
                          {fonts.map((file) => (
                            <li
                              className="flex items-center gap-3"
                              key={createFileFingerprint(file)}
                            >
                              <span className="break-all">{file.name}</span>
                              <button
                                type="button"
                                className="min-h-8 underline"
                                aria-label={`Remove ${file.name}`}
                                onClick={() =>
                                  updateFonts(
                                    fonts.filter((other) => file !== other),
                                  )
                                }
                              >
                                Remove
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                  {(fontLimitMessage || verified?.error) && (
                    <p role="alert" className="text-sm text-red-700">
                      {fontLimitMessage || verified?.error}
                    </p>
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
              result={output}
              description={describeOutput(output)}
              downloadLabel="Download PDF"
              onDownload={downloadPdf}
              onProcessAnother={() => {
                setFonts([]);
                setShowFonts(false);
                setFontLimitMessage("");
                setCheckedFonts(null);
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
