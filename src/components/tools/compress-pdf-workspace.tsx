"use client";
import { useLocalOperation } from "@/hooks/use-local-operation";
import { LocalJobControls } from "@/components/tools/local-job-controls";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PdfViewer } from "@/components/pdf/pdf-viewer";
import { CompressionComparison } from "@/components/tools/compression-comparison";
import { WorkspaceOptions } from "@/components/tools/workspace-panels";

import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { PrivacyNotice } from "@/components/pdf/privacy-notice";
import { DownloadResultCard } from "@/components/tools/download-result-card";
import { MobileActionBar } from "@/components/tools/mobile-action-bar";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { ProgressIndicator } from "@/components/ui/progress-indicator";
import { formatFileSize } from "@/lib/files/format-file-size";
import { createDownload } from "@/lib/files/create-download";
import { createOutputName } from "@/lib/files/create-output-name";
import {
  CompressPdfError,
  compressFidelity,
  parseTargetMegabytes,
  picturePdf,
  picturePdfToTarget,
  picturePresets,
  rewritePdf,
  type CompressMode,
  type PicturePresetId,
} from "@/lib/pdf/compress-pdf";

const modes: CompressMode[] = ["rewrite", "pictures"];
const presets: PicturePresetId[] = ["smaller", "balanced", "clearer"];

export function CompressPdfWorkspace() {
  const [files, setFiles] = useState<LocalUploadedFile[]>([]);
  const [clearSignal, setClearSignal] = useState(0);
  const [mode, setMode] = useState<CompressMode>("rewrite");
  const [preset, setPreset] = useState<PicturePresetId>("balanced");
  const [targetInput, setTargetInput] = useState("");
  const [progress, setProgress] = useState<number | undefined>();
  const abortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef(0);
  const [status, setStatus] = useState<
    "idle" | "processing" | "success" | "error"
  >("idle");
  const [message, setMessage] = useState("Ready");
  const [output, setOutput] = useState<{
    bytes: Uint8Array;
    filename: string;
    keptOriginal: boolean;
    originalBytes: number;
    outputBytes: number;
    pictureSettings?: { quality: number; scale: number };
    targetBytes?: number;
    warnings: string[];
  } | null>(null);
  const selectedFile = files[0];
  const job = useLocalOperation(selectedFile);
  const previewFile = useMemo(
    () =>
      output
        ? new File([new Uint8Array(output.bytes).buffer], output.filename, {
            type: "application/pdf",
          })
        : selectedFile?.file,
    [output, selectedFile],
  );
  let targetError: string | null = null;
  try {
    parseTargetMegabytes(targetInput);
  } catch (error) {
    targetError =
      error instanceof Error ? error.message : "Enter a valid target size.";
  }
  const canCompress =
    Boolean(selectedFile) &&
    status !== "processing" &&
    !job.busy &&
    !targetError;

  useEffect(() => () => abortRef.current?.abort(), []);

  const handleFilesChange = useCallback((nextFiles: LocalUploadedFile[]) => {
    abortRef.current?.abort();
    runIdRef.current += 1;
    setFiles(nextFiles);
    setOutput(null);
    setStatus("idle");
    setMessage("Ready");
    setProgress(undefined);
  }, []);

  function cancelCompression() {
    abortRef.current?.abort();
    abortRef.current = null;
    runIdRef.current += 1;
    setStatus("idle");
    setMessage("Compression cancelled");
    setProgress(undefined);
  }

  async function compress() {
    if (!selectedFile) {
      return;
    }

    const runId = ++runIdRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    const targetBytes = parseTargetMegabytes(targetInput);
    setStatus("processing");
    setProgress(undefined);
    setMessage(
      mode === "rewrite"
        ? "Rewriting the PDF in this tab"
        : "Redrawing pages in this tab",
    );
    setOutput(null);

    try {
      const result = await job.run(
        [selectedFile.file],
        mode === "rewrite" ? "pdf" : "render",
        async ({ checkpoint }) => {
          const bytes = new Uint8Array(await selectedFile.file.arrayBuffer());
          await checkpoint();
          if (controller.signal.aborted) return;
          return mode === "rewrite"
            ? await rewritePdf(bytes)
            : targetBytes
              ? await picturePdfToTarget(bytes, preset, targetBytes, {
                  signal: controller.signal,
                  onProgress: (attempt, attempts, page, pages) => {
                    setProgress(
                      Math.round(
                        ((attempt - 1 + page / pages) / attempts) * 100,
                      ),
                    );
                    setMessage(
                      `Trying picture settings ${attempt} of ${attempts}, page ${page} of ${pages}`,
                    );
                  },
                })
              : await picturePdf(bytes, preset, {
                  signal: controller.signal,
                  onProgress: (_attempt, _attempts, page, pages) => {
                    setProgress(Math.round((page / pages) * 100));
                    setMessage(`Redrawing page ${page} of ${pages}`);
                  },
                });
        },
        controller,
      );
      if (!result) {
        setStatus("idle");
        return;
      }
      if (controller.signal.aborted || runId !== runIdRef.current) return;
      setOutput({
        bytes: result.bytes,
        filename: createOutputName(selectedFile.file.name, {
          extension: ".pdf",
          suffix: "compressed",
        }),
        keptOriginal: result.keptOriginal,
        originalBytes: result.originalBytes,
        outputBytes: result.outputBytes,
        pictureSettings: result.pictureSettings,
        targetBytes,
        warnings:
          targetBytes && result.outputBytes > targetBytes && mode === "rewrite"
            ? [
                ...result.warnings,
                "Lossless rewriting could not reach the target. Choose Page pictures if losing selectable text and interactive content is acceptable.",
              ]
            : result.warnings,
      });
      setStatus("success");
      setMessage("PDF ready");
    } catch (error) {
      if (controller.signal.aborted || runId !== runIdRef.current) return;
      setStatus("error");
      setMessage(
        error instanceof CompressPdfError
          ? error.message
          : "This PDF could not be compressed.",
      );
    } finally {
      if (runId === runIdRef.current) abortRef.current = null;
    }
  }

  function downloadPdf() {
    if (!output) {
      return;
    }

    createDownload(output.bytes, { filename: output.filename });
  }

  return (
    <div className="pb-24 md:pb-0">
      <LocalJobControls job={job} onRetry={() => void compress()} />
      <FileUploader
        handoffTool="compress-pdf"
        acceptedTypes={["pdf"]}
        clearSignal={clearSignal}
        onFilesChange={handleFilesChange}
      />
      <WorkspaceOptions>
        <fieldset className="mt-5">
          <legend className="text-xs font-bold tracking-wide text-amber-800 uppercase">
            Fidelity
          </legend>
          <div className="mt-3 grid gap-3">
            {modes.map((entry) => {
              const fidelity = compressFidelity[entry];
              const selected = mode === entry;

              return (
                <label
                  className={
                    selected
                      ? "rounded-2xl border border-red-600 bg-amber-50 p-4"
                      : "rounded-2xl border border-zinc-200 bg-white p-4"
                  }
                  key={entry}
                >
                  <input
                    checked={selected}
                    className="sr-only"
                    disabled={status === "processing"}
                    name="compress-mode"
                    onChange={() => {
                      setMode(entry);
                      setOutput(null);
                      setStatus("idle");
                    }}
                    type="radio"
                    value={entry}
                  />
                  <h2 className="text-lg font-black text-zinc-950">
                    {fidelity.label}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-zinc-700">
                    {fidelity.detail}
                  </p>
                </label>
              );
            })}
          </div>
        </fieldset>
        <label className="mt-5 block text-sm font-bold text-zinc-950">
          Target size (MB, optional)
          <input
            className="mt-2 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm outline-none focus:border-red-600 focus:ring-2 focus:ring-red-100"
            disabled={status === "processing"}
            inputMode="decimal"
            max={2048}
            min={0.01}
            onChange={(event) => {
              setTargetInput(event.target.value);
              setOutput(null);
              setStatus("idle");
            }}
            placeholder="For example, 2"
            step={0.01}
            type="number"
            value={targetInput}
          />
        </label>
        <p className="mt-2 text-sm leading-6 text-zinc-700">
          Set a maximum output size. Lossless rewrite keeps text selectable;
          Page pictures can reduce image quality to try to reach the target. The
          result may remain above the target when further reduction would be too
          severe.
        </p>
        {targetError ? (
          <p className="mt-2 text-sm text-red-700" role="alert">
            {targetError}
          </p>
        ) : null}
        {mode === "pictures" ? (
          <fieldset className="mt-4">
            <legend className="text-sm font-bold text-zinc-950">
              Picture size
            </legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {presets.map((entry) => (
                <label
                  className={
                    preset === entry
                      ? "min-h-11 cursor-pointer rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white"
                      : "min-h-11 cursor-pointer rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-bold"
                  }
                  key={entry}
                >
                  <input
                    checked={preset === entry}
                    className="sr-only"
                    disabled={status === "processing"}
                    name="picture-size"
                    onChange={() => {
                      setPreset(entry);
                      setOutput(null);
                      setStatus("idle");
                    }}
                    type="radio"
                    value={entry}
                  />
                  {picturePresets[entry].label}
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}
      </WorkspaceOptions>
      {status === "processing" ? (
        <div className="mt-5">
          <ProgressIndicator label={message} value={progress} />
          <Button
            className="mt-3"
            onClick={cancelCompression}
            type="button"
            variant="secondary"
          >
            Cancel compression
          </Button>
        </div>
      ) : null}
      {status === "error" ? (
        <div className="mt-5">
          <ErrorState description={message} title="Compression failed" />
        </div>
      ) : null}
      {output ? (
        <div className="mt-5">
          <DownloadResultCard
            result={output}
            description={describeOutput(output)}
            downloadLabel="Download PDF"
            onDownload={downloadPdf}
            onProcessAnother={() => {
              setOutput(null);
              setStatus("idle");
              setClearSignal((current) => current + 1);
            }}
            title="Your PDF is ready"
          />
          {output.warnings.length > 0 ? (
            <ul className="mt-4 list-disc space-y-1 pl-5 text-sm leading-6 text-zinc-700">
              {output.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <div className="mt-5 hidden justify-end md:flex">
        <Button
          disabled={!canCompress}
          onClick={() => void compress()}
          type="button"
        >
          Compress PDF
        </Button>
      </div>
      {output && selectedFile && previewFile ? (
        <CompressionComparison
          original={selectedFile.file}
          compressed={previewFile}
        />
      ) : previewFile ? (
        <PdfViewer file={previewFile} />
      ) : null}
      <div className="mt-4">
        <PrivacyNotice />
      </div>
      <MobileActionBar
        disabled={!canCompress}
        label="Compress PDF"
        onClick={() => void compress()}
      />
    </div>
  );
}

function describeOutput(output: {
  keptOriginal: boolean;
  originalBytes: number;
  outputBytes: number;
  pictureSettings?: { quality: number; scale: number };
  targetBytes?: number;
}) {
  const sizes = `${formatFileSize(output.originalBytes)} to ${formatFileSize(output.outputBytes)}.`;

  if (output.targetBytes) {
    const target = formatFileSize(output.targetBytes);
    const result =
      output.outputBytes <= output.targetBytes
        ? `Target met (${target}).`
        : `Target not reached (${target}).`;
    const settings = output.pictureSettings
      ? ` Used ${Math.round(output.pictureSettings.quality * 100)}% JPEG quality at ${output.pictureSettings.scale}x resolution.`
      : "";
    const original = output.keptOriginal ? " The original PDF was kept." : "";
    return `${sizes} ${result}${original}${settings}`;
  }

  if (output.keptOriginal) {
    return `${sizes} The new copy was not smaller, so this download is your original file.`;
  }

  return sizes;
}
