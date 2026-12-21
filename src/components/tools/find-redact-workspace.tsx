"use client";
import { useLocalOperation } from "@/hooks/use-local-operation";
import { LocalJobControls } from "@/components/tools/local-job-controls";

import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { PrivacyNotice } from "@/components/pdf/privacy-notice";
import { DownloadResultCard } from "@/components/tools/download-result-card";
import { MobileActionBar } from "@/components/tools/mobile-action-bar";
import { OutputCheckReportPanel } from "@/components/tools/output-check-report-panel";
import { PiiMatchPreview } from "@/components/tools/pii-match-preview";
import {
  PiiReviewQueue,
  type ReviewDecision,
} from "@/components/tools/pii-review-queue";
import { RedactionCheckNotice } from "@/components/tools/redaction-check-notice";
import {
  WorkspaceOptions,
  WorkspacePreview,
} from "@/components/tools/workspace-panels";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { createDownload } from "@/lib/files/create-download";
import { findPiiInDocument } from "@/lib/pdf/find-pii-pdf";
import {
  findPiiMatches,
  piiPresetLabels,
  type PiiMatch,
  type PiiMatchBox,
  type PiiPreset,
} from "@/lib/pdf/find-pii";
import { ocrPdfPage } from "@/lib/pdf/ocr-pii";
import {
  createOutputCheckReport,
  outputNeedsReview,
  type OutputCheckReport,
} from "@/lib/pdf/output-check-report";
import { destroyLoadingTask, getPdfJs } from "@/lib/pdf/pdfjs";
import { percentRectToPdfRegion, redactPdf } from "@/lib/pdf/redact-pdf";
import {
  verifyTokensRemovedFromTextLayer,
  type RedactionCheckResult,
} from "@/lib/pdf/redaction-check";

type ListedMatch = Omit<PiiMatch, "kind"> & {
  decision: ReviewDecision;
  id: string;
  kind: PiiMatch["kind"] | "manual";
  source: "text" | "ocr" | "manual";
};

const allPresets: PiiPreset[] = ["email", "phone", "id"];

export function FindRedactWorkspace() {
  const ocrRunRef = useRef(0);
  const retryAction = useRef<(() => Promise<void>) | null>(null);
  const [files, setFiles] = useState<LocalUploadedFile[]>([]);
  const [clearSignal, setClearSignal] = useState(0);
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [presets, setPresets] = useState<PiiPreset[]>(allPresets);
  const [customPhrase, setCustomPhrase] = useState("");
  const [matches, setMatches] = useState<ListedMatch[]>([]);
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [textlessPages, setTextlessPages] = useState<number[]>([]);
  const [ocrScannedPages, setOcrScannedPages] = useState<number[]>([]);
  const [status, setStatus] = useState<
    "idle" | "searching" | "ocr" | "processing" | "success" | "error"
  >("idle");
  const [message, setMessage] = useState("Ready");
  const [output, setOutput] = useState<{
    bytes: ArrayBuffer;
    filename: string;
    redactionCheck: RedactionCheckResult | null;
    report: OutputCheckReport;
    totalPages: number;
  } | null>(null);
  const selectedFile = files[0];
  const job = useLocalOperation(selectedFile);
  const runLocal = job.run;
  useEffect(() => {
    retryAction.current = null;
  }, [selectedFile]);
  const accepted = matches.filter((match) => match.decision === "accepted");
  const pendingCount = matches.filter(
    (match) => match.decision === "pending",
  ).length;
  const canSearch =
    Boolean(selectedFile && document) &&
    status !== "processing" &&
    !job.busy &&
    status !== "ocr" &&
    status !== "searching";
  const canRedact =
    Boolean(selectedFile && document && accepted.length > 0) &&
    pendingCount === 0 &&
    status !== "processing" &&
    !job.busy &&
    status !== "searching" &&
    status !== "ocr";

  const handleFilesChange = useCallback((nextFiles: LocalUploadedFile[]) => {
    ocrRunRef.current += 1;
    setFiles(nextFiles);
    setMatches([]);
    setActiveMatchId(null);
    setTextlessPages([]);
    setOcrScannedPages([]);
    setPageNumber(1);
    setStatus("idle");
    setMessage("Ready");
    setOutput(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: PDFDocumentLoadingTask | null = null;
    let loadedDocument: PDFDocumentProxy | null = null;

    async function loadDocument() {
      setDocument(null);

      if (!selectedFile) {
        return;
      }

      const pdfjs = await getPdfJs();
      const buffer = await selectedFile.file.arrayBuffer();
      loadingTask = pdfjs.getDocument({
        data: new Uint8Array(buffer),
        disableAutoFetch: true,
        disableStream: true,
        useWorkerFetch: false,
      });
      loadedDocument = await loadingTask.promise;

      if (cancelled) {
        await loadedDocument.cleanup();
        return;
      }

      setDocument(loadedDocument);
    }

    void loadDocument();

    return () => {
      cancelled = true;
      void loadedDocument?.cleanup();
      destroyLoadingTask(loadingTask);
    };
  }, [selectedFile]);

  async function searchMatches() {
    retryAction.current = searchMatches;
    if (!document) {
      return;
    }

    setStatus("searching");
    setMessage("Searching the text layer locally");
    setOutput(null);

    try {
      const pagesWithoutText: number[] = [];
      const found = await runLocal(
        selectedFile ? [selectedFile.file] : [],
        "pdf",
        ({ signal, report }) =>
          findPiiInDocument(
            document,
            { customPhrase, presets },
            (page, hasSelectableText) => {
              if (!hasSelectableText) pagesWithoutText.push(page);
            },
            { signal, onProgress: report },
          ),
      );
      if (!found) {
        setStatus("idle");
        return;
      }
      setTextlessPages(pagesWithoutText);
      setOcrScannedPages([]);
      setActiveMatchId(null);
      setMatches((current) => [
        ...current.filter((match) => match.source === "manual"),
        ...found.map((match, index) => ({
          ...match,
          decision: "pending" as const,
          id: `match-${index}`,
          source: "text" as const,
        })),
      ]);
      setStatus("idle");
      setMessage(
        found.length === 0
          ? "No text-layer matches. Scanned pages without selectable text will not appear."
          : `${found.length} suggestion${found.length === 1 ? "" : "s"} found. Review each one before redacting.`,
      );
    } catch {
      setStatus("error");
      setMessage("PDFForge could not search this PDF.");
    }
  }

  async function scanTextlessPagesWithOcr() {
    retryAction.current = scanTextlessPagesWithOcr;
    if (!document || textlessPages.length === 0) return;

    const run = ++ocrRunRef.current;
    setStatus("ocr");
    setOutput(null);
    const found: ListedMatch[] = [];
    const completed: number[] = [];

    try {
      const done = await runLocal(
        selectedFile ? [selectedFile.file] : [],
        "ocr",
        async ({ signal, checkpoint }) => {
          for (const pageNumber of textlessPages) {
            await checkpoint();
            setMessage(
              `Running local English OCR on page ${pageNumber} of ${document!.numPages}`,
            );
            const { pageSize, runs } = await ocrPdfPage(
              document!,
              pageNumber,
              signal,
            );
            if (run !== ocrRunRef.current) return;
            found.push(
              ...findPiiMatches(runs, { customPhrase, presets }, pageSize).map(
                (match) => ({
                  ...match,
                  decision: "pending" as const,
                  id: `ocr-${pageNumber}-${crypto.randomUUID()}`,
                  source: "ocr" as const,
                }),
              ),
            );
            completed.push(pageNumber);
          }
          return true;
        },
      );
      if (!done) {
        setStatus("idle");
        return;
      }
      setMatches((current) => [
        ...current.filter((match) => match.source !== "ocr"),
        ...found,
      ]);
      setOcrScannedPages(completed);
      setStatus("idle");
      setMessage(
        `${found.length} OCR suggestion${found.length === 1 ? "" : "s"} found on pages without selectable text. Check each page visually; OCR can miss text.`,
      );
    } catch (error) {
      if (run !== ocrRunRef.current) return;
      setStatus("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Local OCR could not read these pages.",
      );
    }
  }

  function addManualBox(box: PiiMatchBox) {
    const id = `manual-${crypto.randomUUID()}`;
    setMatches((current) => [
      ...current,
      {
        box,
        decision: "accepted",
        id,
        kind: "manual",
        source: "manual",
        text: "Manual redaction box",
      },
    ]);
    setActiveMatchId(id);
    setOutput(null);
  }

  async function runRedaction() {
    retryAction.current = runRedaction;
    if (
      !selectedFile ||
      !document ||
      accepted.length === 0 ||
      pendingCount > 0
    ) {
      return;
    }

    setStatus("processing");
    setMessage("Rasterizing accepted matches locally");
    setOutput(null);

    try {
      const next = await runLocal(
        [selectedFile.file],
        "ocr",
        async ({ signal, report: reportProgress, checkpoint }) => {
          const regions = [];

          for (const match of accepted) {
            await checkpoint();
            const page = await document!.getPage(match.box.pageNumber);
            const viewport = page.getViewport({ scale: 1 });
            regions.push(
              percentRectToPdfRegion(
                { height: viewport.height, width: viewport.width },
                match.box.pageNumber,
                match.box,
              ),
            );
            page.cleanup();
          }

          const result = await redactPdf(selectedFile.file, {
            regions,
            signal,
            onProgress: reportProgress,
            sourceName: selectedFile.file.name,
          });
          const textTokens = accepted
            .filter((match) => match.source === "text")
            .map((match) => match.text);
          const redactionCheck =
            textTokens.length > 0
              ? await verifyTokensRemovedFromTextLayer(
                  result.outputBytes,
                  textTokens,
                ).catch(() => null)
              : null;
          setMessage("Checking the redacted output locally");
          const report = await createOutputCheckReport(result.outputBytes, {
            signal,
            expectedPageCount: result.totalPages,
            manualRegionCount: accepted.filter(
              (match) => match.source === "manual",
            ).length,
            ocrSuggestionCount: accepted.filter(
              (match) => match.source === "ocr",
            ).length,
            ocrTokens: accepted
              .filter((match) => match.source === "ocr")
              .map((match) => match.text),
            onRenderPage: (checked, total) =>
              setMessage(
                `Checking rendered output page ${checked} of ${total}`,
              ),
            operations: ["redact-pdf"],
            textCheck: redactionCheck,
            textTokens,
            uninspectedImagePages: textlessPages.length,
          });

          return {
            bytes: result.outputBytes,
            filename: result.filename,
            redactionCheck,
            report,
            totalPages: result.totalPages,
          };
        },
      );
      if (!next) {
        setStatus("idle");
        return;
      }
      setOutput(next);
      setStatus("success");
      setMessage("Redacted PDF is ready");
    } catch (error) {
      setStatus("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "PDFForge could not redact this PDF.",
      );
    }
  }

  function processAnother() {
    ocrRunRef.current += 1;
    setMatches([]);
    setActiveMatchId(null);
    setTextlessPages([]);
    setOcrScannedPages([]);
    setOutput(null);
    setStatus("idle");
    setClearSignal((signal) => signal + 1);
  }

  function togglePreset(preset: PiiPreset) {
    setPresets((current) =>
      current.includes(preset)
        ? current.filter((item) => item !== preset)
        : [...current, preset],
    );
  }

  if (status === "success" && output) {
    return (
      <DownloadResultCard
        result={output}
        description={`${output.totalPages} pages processed locally. Confirmed matches were rasterized black.`}
        needsReview={outputNeedsReview(output.report)}
        onDownload={() =>
          createDownload(
            new Blob([output.bytes], { type: "application/pdf" }),
            {
              filename: output.filename,
            },
          )
        }
        onProcessAnother={processAnother}
        title={
          outputNeedsReview(output.report)
            ? "Review the output PDF"
            : "Your PDF is ready"
        }
      >
        {output.redactionCheck ? (
          <RedactionCheckNotice result={output.redactionCheck} />
        ) : null}
        <OutputCheckReportPanel report={output.report} />
      </DownloadResultCard>
    );
  }

  return (
    <div className="pb-24 md:pb-0">
      <LocalJobControls
        job={job}
        onRetry={() => void retryAction.current?.()}
      />
      <FileUploader
        acceptedTypes={["pdf"]}
        clearSignal={clearSignal}
        multiple={false}
        onFilesChange={handleFilesChange}
      />

      {selectedFile && document ? (
        <WorkspaceOptions>
          <section className="mt-6 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-black">Find PII for review</h2>
            <p className="mt-2 text-sm leading-6 text-zinc-600">
              Pick patterns or type a phrase. Matches are highlighted for
              review. Only accepted hits are rasterized with the same redaction
              path as Redact PDF. After text search, you can run local English
              OCR on pages without selectable text.
            </p>
            <fieldset className="mt-4">
              <legend className="text-sm font-bold">Patterns</legend>
              <ul className="mt-2 space-y-2">
                {allPresets.map((preset) => (
                  <li key={preset}>
                    <label className="flex min-h-11 items-center gap-3 text-sm font-bold">
                      <input
                        checked={presets.includes(preset)}
                        className="size-4 accent-red-600"
                        onChange={() => togglePreset(preset)}
                        type="checkbox"
                      />
                      {piiPresetLabels[preset]}
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
            <label className="mt-4 block text-sm font-bold">
              Custom phrase
              <input
                className="mt-2 min-h-11 w-full rounded-lg border border-zinc-300 px-3 text-sm font-normal"
                onChange={(event) => setCustomPhrase(event.target.value)}
                placeholder="Exact words to find"
                value={customPhrase}
              />
            </label>
            <div className="mt-4">
              <Button
                disabled={!canSearch}
                onClick={() => void searchMatches()}
                type="button"
              >
                Find matches
              </Button>
            </div>
          </section>
        </WorkspaceOptions>
      ) : null}

      {selectedFile && document ? (
        <section className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,0.8fr)]">
          <WorkspacePreview>
            <PiiMatchPreview
              key={pageNumber}
              activeId={activeMatchId}
              document={document}
              matches={matches.filter(
                (match) => match.box.pageNumber === pageNumber,
              )}
              onAddManualBox={addManualBox}
              pageNumber={pageNumber}
            />
          </WorkspacePreview>
          <WorkspaceOptions>
            <div>
              <label className="block text-sm font-bold">
                Page
                <select
                  className="mt-2 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm"
                  onChange={(event) =>
                    setPageNumber(Number(event.target.value))
                  }
                  value={pageNumber}
                >
                  {Array.from({ length: document.numPages }, (_, index) => (
                    <option key={index + 1} value={index + 1}>
                      Page {index + 1}
                    </option>
                  ))}
                </select>
              </label>
              <PiiReviewQueue
                activeId={activeMatchId}
                matches={matches.map((match) => ({
                  category:
                    match.kind === "manual"
                      ? "Manual region"
                      : match.kind === "custom"
                        ? "Custom phrase"
                        : piiPresetLabels[match.kind],
                  decision: match.decision,
                  evidence:
                    match.source === "manual"
                      ? "Box drawn on the page; inspect its coverage before export."
                      : match.source === "ocr"
                        ? "Local English OCR suggestion; verify the image and box visually."
                        : match.kind === "custom"
                          ? "Exact phrase found in selectable text."
                          : "Pattern found in selectable text; review the surrounding page.",
                  id: match.id,
                  pageNumber: match.box.pageNumber,
                  text: match.text,
                }))}
                onDecision={(id, decision) =>
                  setMatches((current) =>
                    current.map((match) =>
                      match.id === id ? { ...match, decision } : match,
                    ),
                  )
                }
                onDecisionAll={(decision) =>
                  setMatches((current) =>
                    current.map((match) =>
                      match.decision === "pending"
                        ? { ...match, decision }
                        : match,
                    ),
                  )
                }
                onView={(id, page) => {
                  setActiveMatchId(id);
                  setPageNumber(page);
                }}
              />
              {textlessPages.length > 0 ? (
                <p className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm leading-6 text-amber-950">
                  Manual review needed: no selectable text was found on page
                  {textlessPages.length === 1 ? " " : "s "}
                  {textlessPages.join(", ")}. These pages may be scans or blank;
                  text search could not inspect image text.
                  {ocrScannedPages.length > 0
                    ? " Local English OCR was run on these pages; it can still miss text."
                    : " Run local English OCR for suggestions, then check the pages visually."}
                </p>
              ) : null}
              {textlessPages.length > 0 ? (
                <div className="mt-3">
                  <Button
                    disabled={
                      status === "ocr" ||
                      status === "processing" ||
                      status === "searching"
                    }
                    onClick={() => void scanTextlessPagesWithOcr()}
                    type="button"
                    variant="secondary"
                  >
                    {ocrScannedPages.length > 0
                      ? "Run OCR again"
                      : "Scan textless pages with OCR"}
                  </Button>
                </div>
              ) : null}
              {pendingCount > 0 ? (
                <p className="mt-3 text-sm font-semibold text-amber-900">
                  Review {pendingCount} pending suggestion
                  {pendingCount === 1 ? "" : "s"} before redacting.
                </p>
              ) : null}
              <div className="mt-5 hidden md:block">
                <Button
                  disabled={!canRedact}
                  onClick={() => void runRedaction()}
                  type="button"
                >
                  Redact accepted matches
                </Button>
              </div>
            </div>
          </WorkspaceOptions>
        </section>
      ) : null}

      {status === "searching" || status === "ocr" || status === "processing" ? (
        <p
          className="mt-6 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm font-semibold"
          role="status"
        >
          {message}
        </p>
      ) : null}

      {status === "idle" && message !== "Ready" ? (
        <p className="mt-6 text-sm font-semibold text-zinc-700" role="status">
          {message}
        </p>
      ) : null}

      {status === "error" ? (
        <div className="mt-8">
          <ErrorState description={message} title="Find and redact failed" />
        </div>
      ) : null}

      <div className="mt-7">
        <PrivacyNotice />
      </div>
      <MobileActionBar
        disabled={matches.length === 0 ? !canSearch : !canRedact}
        label={
          matches.length === 0 ? "Find matches" : "Redact accepted matches"
        }
        onClick={() =>
          void (matches.length === 0 ? searchMatches() : runRedaction())
        }
      />
    </div>
  );
}
