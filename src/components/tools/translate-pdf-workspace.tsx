"use client";

import { useCallback, useEffect, useState } from "react";
import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { DownloadResultCard } from "@/components/tools/download-result-card";
import { LocalJobControls } from "@/components/tools/local-job-controls";
import { Button } from "@/components/ui/button";
import { useLocalOperation } from "@/hooks/use-local-operation";
import { createDownload } from "@/lib/files/create-download";
import {
  getLocalTranslatorApi,
  translationLanguages,
} from "@/lib/pdf/local-translator";
import {
  maxTranslationBytes,
  maxTranslationPages,
  translatePdf,
} from "@/lib/pdf/translate-pdf";

export function TranslatePdfWorkspace() {
  const [files, setFiles] = useState<LocalUploadedFile[]>([]);
  const [clearSignal, setClearSignal] = useState(0);
  const [source, setSource] = useState("en");
  const [target, setTarget] = useState("hi");
  const [availability, setAvailability] = useState<{
    pair: string;
    status: string;
  } | null>(null);
  const [result, setResult] = useState<Awaited<
    ReturnType<typeof translatePdf>
  > | null>(null);
  const [error, setError] = useState("");
  const [modelProgress, setModelProgress] = useState<number | null>(null);
  const file = files[0];
  const job = useLocalOperation(file);
  const pair = `${source}:${target}`;
  const status = availability?.pair === pair ? availability.status : "checking";

  useEffect(() => {
    let active = true;
    const api = getLocalTranslatorApi();
    void Promise.resolve()
      .then(async () => {
        if (!api) return "unsupported";
        if (source === target) return "same";
        try {
          return await api.availability({
            sourceLanguage: source,
            targetLanguage: target,
          });
        } catch {
          return "unavailable";
        }
      })
      .then((status) => {
        if (active) setAvailability({ pair, status });
      });
    return () => {
      active = false;
    };
  }, [pair, source, target]);

  const handleFiles = useCallback((nextFiles: LocalUploadedFile[]) => {
    setFiles(nextFiles);
    setResult(null);
    setError("");
  }, []);

  async function start() {
    const api = getLocalTranslatorApi();
    if (
      !file ||
      !api ||
      !["available", "downloadable", "downloading"].includes(status) ||
      source === target ||
      job.busy ||
      !file.pageCount ||
      file.pageCount > maxTranslationPages
    )
      return;
    setError("");
    setResult(null);
    setModelProgress(null);
    const controller = new AbortController();
    // Start creation directly in the click handler; downloads require user activation.
    try {
      const creation = api.create({
        sourceLanguage: source,
        targetLanguage: target,
        signal: controller.signal,
        monitor(monitor) {
          monitor.addEventListener("downloadprogress", (event) => {
            if (!controller.signal.aborted) {
              setModelProgress(
                Math.round((event as ProgressEvent).loaded * 100),
              );
            }
          });
        },
      });
      // Creation can reject before a queued job gets access to the worker.
      void creation.catch(() => {});
      try {
        const output = await job.run(
          [file.file],
          "conversion",
          async ({ signal, report }) => {
            report(0, 1, "Preparing on-device translation model");
            const translator = await creation;
            setModelProgress(null);
            return translatePdf(file.file, translator, {
              targetLanguage: target,
              signal,
              onProgress: report,
            });
          },
          controller,
        );
        if (output) setResult(output);
      } finally {
        controller.abort();
        const translator = await creation.catch(() => undefined);
        translator?.destroy();
        setModelProgress(null);
      }
    } catch (error) {
      if (!controller.signal.aborted || job.state.phase !== "cancelled") {
        setError(
          error instanceof Error
            ? error.message
            : "The browser could not translate this PDF.",
        );
      }
    }
  }

  if (result) {
    return (
      <DownloadResultCard
        result={result}
        title="Your translated PDF is ready"
        needsReview
        description={`Text processed on ${result.translatedPages} of ${result.pageCount} pages.${result.translatedPages < result.pageCount ? " Pages without supported text remain untranslated." : ""}${result.skippedRuns ? ` ${result.skippedRuns} unsupported text runs were left unchanged.` : ""} Output is image-based; review the translation and layout before sharing.`}
        downloadLabel="Download translated PDF"
        onDownload={() =>
          createDownload(result.bytes, { filename: result.filename })
        }
        onProcessAnother={() => {
          setResult(null);
          setFiles([]);
          setClearSignal((n) => n + 1);
        }}
      />
    );
  }

  const notice =
    status === "unsupported"
      ? "On-device translation is not available in this browser. Use a supported desktop browser, such as recent Chrome."
      : status === "unavailable"
        ? "This language pair is not available on this device. Try another pair."
        : status === "same"
          ? "Choose two different languages."
          : status === "checking"
            ? "Checking on-device language availability..."
            : status === "available"
              ? "The on-device translation model is ready."
              : "The browser may need to download a language model first. Your document text is not uploaded.";
  const canTranslate =
    Boolean(file?.pageCount && file.pageCount <= maxTranslationPages) &&
    ["available", "downloadable", "downloading"].includes(status) &&
    !job.busy;

  return (
    <div>
      <FileUploader
        acceptedTypes={["pdf"]}
        clearSignal={clearSignal}
        handoffTool="translate-pdf"
        maxFileSizeBytes={maxTranslationBytes}
        multiple={false}
        onFilesChange={handleFiles}
      />
      <section className="mt-6 rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="text-lg font-bold">Translation settings</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold">
            Original language
            <select
              className="mt-2 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3"
              disabled={job.busy}
              value={source}
              onChange={(e) => setSource(e.target.value)}
            >
              {translationLanguages.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Translate to
            <select
              className="mt-2 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3"
              disabled={job.busy}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            >
              {translationLanguages.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p role="status" className="mt-4 text-sm leading-6 text-zinc-700">
          {notice}
        </p>
        <p className="mt-2 text-sm leading-6 text-zinc-600">
          Up to 20 pages and 25 MB. Keeps page dimensions and attempts to retain
          images and text positions. Scanned images and rotated text may remain
          untranslated. Output is flattened to images, without selectable text,
          interactive fields, or digital signatures. Complex backgrounds and
          longer translations may change the appearance.
        </p>
        {file?.pageCount && file.pageCount > maxTranslationPages ? (
          <p role="alert" className="mt-3 text-sm text-red-700">
            Split this PDF into documents of 20 pages or fewer first.
          </p>
        ) : null}
        {error ? (
          <p className="mt-3 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
        {modelProgress !== null && job.busy ? (
          <p className="mt-3 text-sm" role="status">
            Language model download: {Math.min(100, modelProgress)}%
          </p>
        ) : null}
        <LocalJobControls job={job} />
        <div className="mt-5 flex justify-end">
          <Button
            type="button"
            disabled={!canTranslate}
            onClick={() => void start()}
          >
            Translate PDF
          </Button>
        </div>
      </section>
    </div>
  );
}
