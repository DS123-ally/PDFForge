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
import { createOutputName } from "@/lib/files/create-output-name";
import type { PiiMatchBox } from "@/lib/pdf/find-pii";
import { ocrPdfPage } from "@/lib/pdf/ocr-pii";
import {
  createOutputCheckReport,
  outputNeedsReview,
  type OutputCheckReport,
} from "@/lib/pdf/output-check-report";
import { percentRectToPdfRegion, redactPdf } from "@/lib/pdf/redact-pdf";
import { destroyLoadingTask, getPdfJs } from "@/lib/pdf/pdfjs";
import {
  verifyTokensRemovedFromTextLayer,
  type RedactionCheckResult,
} from "@/lib/pdf/redaction-check";
import {
  countByRiskKind,
  findPrivacyRiskMatches,
  privacyRiskChips,
  privacyRiskLabels,
  scanPrivacyRisk,
  type PrivacyRiskMatch,
  type PrivacyRiskReport,
} from "@/lib/pdf/privacy-risk";
import {
  defaultPrivacySanitizeOptions,
  sanitizePdfBuffer,
} from "@/lib/pdf/privacy-sanitize";

type ListedMatch = Omit<PrivacyRiskMatch, "kind"> & {
  decision: ReviewDecision;
  id: string;
  kind: PrivacyRiskMatch["kind"] | "manual";
  source: "text" | "ocr" | "manual";
};

export function PrivacyRiskScannerWorkspace() {
  const ocrRunRef = useRef(0);
  const retryAction = useRef<(() => Promise<void>) | null>(null);
  const [files, setFiles] = useState<LocalUploadedFile[]>([]);
  const [clearSignal, setClearSignal] = useState(0);
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [matches, setMatches] = useState<ListedMatch[]>([]);
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [report, setReport] = useState<PrivacyRiskReport | null>(null);
  const [ocrScannedPages, setOcrScannedPages] = useState<number[]>([]);
  const [status, setStatus] = useState<
    "idle" | "scanning" | "ocr" | "processing" | "success" | "error"
  >("idle");
  const [message, setMessage] = useState("Ready");
  const [output, setOutput] = useState<{
    bytes: ArrayBuffer;
    filename: string;
    redactedCount: number;
    redactionCheck: RedactionCheckResult | null;
    outputCheckReport: OutputCheckReport;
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
  const exportLabel =
    accepted.length > 0 ? "Download redacted PDF" : "Download sanitized PDF";
  const counts = report ? countByRiskKind(report) : null;
  if (counts) {
    for (const match of matches) {
      if (match.source === "ocr" && match.kind !== "manual") {
        counts[match.kind] += 1;
        if (match.kind === "gst") counts.ifsc += 1;
      }
    }
  }
  const canExport =
    Boolean(selectedFile && document && report) &&
    pendingCount === 0 &&
    status !== "processing" &&
    !job.busy &&
    status !== "scanning" &&
    status !== "ocr";

  const handleFilesChange = useCallback((nextFiles: LocalUploadedFile[]) => {
    ocrRunRef.current += 1;
    setFiles(nextFiles);
    setMatches([]);
    setActiveMatchId(null);
    setReport(null);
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

  useEffect(() => {
    if (!selectedFile || !document) {
      return;
    }

    let cancelled = false;

    async function runScan() {
      retryAction.current = runScan;
      if (!selectedFile || !document) {
        return;
      }

      const pdf = document;
      const file = selectedFile;
      setStatus("scanning");
      setMessage("Scanning the text layer and document structure locally");
      setOutput(null);

      try {
        const nextReport = await runLocal(
          [file.file],
          "pdf",
          async ({ signal, report, checkpoint }) => {
            const bytes = await file.file.arrayBuffer();
            await checkpoint();
            return scanPrivacyRisk(bytes, pdf, { signal, onProgress: report });
          },
        );
        if (!nextReport) {
          if (!cancelled) setStatus("idle");
          return;
        }

        if (cancelled) {
          return;
        }

        setReport(nextReport);
        setMatches(
          nextReport.matches.map((match, index) => ({
            ...match,
            decision: "pending",
            id: `risk-${index}`,
            source: "text",
          })),
        );
        setStatus("idle");
        setMessage(
          nextReport.matches.length === 0 && nextReport.notes.length === 0
            ? "No text-layer or structure hits. Scanned pages without selectable text may still hide data in images."
            : `Found ${nextReport.matches.length} page suggestion${nextReport.matches.length === 1 ? "" : "s"} and ${nextReport.notes.length} structure note${nextReport.notes.length === 1 ? "" : "s"}. Review each suggestion before export.`,
        );
      } catch {
        if (!cancelled) {
          setStatus("error");
          setMessage("PDFForge could not scan this PDF.");
        }
      }
    }

    void runScan();

    return () => {
      cancelled = true;
    };
  }, [document, selectedFile, runLocal]);

  async function scanTextlessPagesWithOcr() {
    retryAction.current = scanTextlessPagesWithOcr;
    if (!document || !report || report.textlessPages.length === 0) return;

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
          for (const pageNumber of report.textlessPages) {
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
              ...findPrivacyRiskMatches(runs, pageSize).map((match) => ({
                ...match,
                decision: "pending" as const,
                id: `ocr-risk-${pageNumber}-${crypto.randomUUID()}`,
                source: "ocr" as const,
              })),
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
        `${found.length} OCR suggestion${found.length === 1 ? "" : "s"} found. Check every image page visually; OCR can miss text.`,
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
    const id = `manual-risk-${crypto.randomUUID()}`;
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

  async function exportRedactedPdf() {
    retryAction.current = exportRedactedPdf;
    if (!selectedFile || !document || !report || pendingCount > 0) {
      return;
    }

    setStatus("processing");
    setMessage("Writing a redacted local copy");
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

          let bytes: ArrayBuffer = await selectedFile.file.arrayBuffer();
          let totalPages = document!.numPages;

          if (regions.length > 0 || report.hiddenTextPages.length > 0) {
            const redacted = await redactPdf(selectedFile.file, {
              rasterizePages: report.hiddenTextPages,
              regions,
              signal,
              onProgress: reportProgress,
              sourceName: selectedFile.file.name,
            });
            bytes = redacted.outputBytes;
            totalPages = redacted.totalPages;
          }

          const sanitized = await sanitizePdfBuffer(
            bytes,
            defaultPrivacySanitizeOptions,
            selectedFile.file.name,
          );
          const textTokens = accepted
            .filter((match) => match.source === "text")
            .map((match) => match.text);
          const redactionCheck =
            textTokens.length > 0
              ? await verifyTokensRemovedFromTextLayer(
                  sanitized.outputBytes,
                  textTokens,
                ).catch(() => null)
              : null;
          setMessage("Checking the reviewed output locally");
          const outputCheckReport = await createOutputCheckReport(
            sanitized.outputBytes,
            {
              signal,
              expectedPageCount: totalPages,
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
              operations:
                accepted.length > 0
                  ? ["redact-pdf", "sanitize-pdf"]
                  : ["sanitize-pdf"],
              sanitize: defaultPrivacySanitizeOptions,
              textCheck: redactionCheck,
              textTokens,
              uninspectedImagePages: report.textlessPages.length,
            },
          );

          return {
            bytes: sanitized.outputBytes,
            filename: createOutputName(selectedFile.file.name, {
              suffix: accepted.length > 0 ? "redacted" : "sanitized",
            }),
            redactedCount: accepted.length,
            redactionCheck,
            outputCheckReport,
            totalPages,
          };
        },
      );
      if (!next) {
        setStatus("idle");
        return;
      }
      setOutput(next);
      setStatus("success");
      setMessage("Reviewed PDF is ready");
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
    setReport(null);
    setOcrScannedPages([]);
    setOutput(null);
    setStatus("idle");
    setClearSignal((signal) => signal + 1);
  }

  if (status === "success" && output) {
    return (
      <DownloadResultCard
        result={output}
        description={
          output.redactedCount > 0
            ? `${output.totalPages} pages processed locally. Accepted identifiers were rasterized and common metadata was stripped.`
            : `${output.totalPages} pages processed locally. No suggestions were accepted; common metadata was stripped.`
        }
        onDownload={() =>
          createDownload(
            new Blob([output.bytes], { type: "application/pdf" }),
            { filename: output.filename },
          )
        }
        onProcessAnother={processAnother}
        needsReview={outputNeedsReview(output.outputCheckReport)}
        title={
          outputNeedsReview(output.outputCheckReport)
            ? "Review the output PDF"
            : output.redactedCount > 0
              ? "Your redacted PDF is ready"
              : "Your sanitized PDF is ready"
        }
      >
        {output.redactedCount > 0 ? (
          <>
            {output.redactionCheck ? (
              <RedactionCheckNotice result={output.redactionCheck} />
            ) : null}
          </>
        ) : null}
        <OutputCheckReportPanel report={output.outputCheckReport} />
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

      <WorkspaceOptions>
        <ul className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {privacyRiskChips.map((chip) => {
            const count = counts?.[chip.kind] ?? 0;
            const active = count > 0;

            return (
              <li
                className={
                  active
                    ? "rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-900"
                    : "rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-semibold text-zinc-700"
                }
                key={chip.kind}
              >
                <span className="text-zinc-500">• </span>
                {chip.label}
                {active ? (
                  <span className="ml-2 text-xs font-bold text-red-700">
                    {count}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      </WorkspaceOptions>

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
              <div className="mt-4 hidden md:block">
                <Button
                  disabled={!canExport}
                  onClick={() => void exportRedactedPdf()}
                  type="button"
                >
                  {exportLabel}
                </Button>
              </div>
              <PiiReviewQueue
                activeId={activeMatchId}
                matches={matches.map((match) => ({
                  category:
                    match.kind === "manual"
                      ? "Manual region"
                      : privacyRiskLabels[match.kind],
                  decision: match.decision,
                  evidence:
                    match.source === "manual"
                      ? "Box drawn on the page; inspect its coverage before export."
                      : match.source === "ocr"
                        ? "Local English OCR suggestion; verify the image and box visually."
                        : riskEvidence(match.kind as PrivacyRiskMatch["kind"]),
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
              {report?.textlessPages.length ? (
                <p className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm leading-6 text-amber-950">
                  Manual review needed: no selectable text was found on page
                  {report.textlessPages.length === 1 ? " " : "s "}
                  {report.textlessPages.join(", ")}. These pages may be scans or
                  blank; text search could not inspect image text.
                  {ocrScannedPages.length > 0
                    ? " Local English OCR was run on these pages; it can still miss text."
                    : " Run local English OCR for suggestions, then check the pages visually."}
                </p>
              ) : null}
              {report?.textlessPages.length ? (
                <div className="mt-3">
                  <Button
                    disabled={
                      status === "ocr" ||
                      status === "processing" ||
                      status === "scanning"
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
                  {pendingCount === 1 ? "" : "s"} before export.
                </p>
              ) : null}
              {report?.notes.length ? (
                <div className="mt-5 space-y-3">
                  {report.notes.map((note) => (
                    <section
                      className="rounded-lg border border-zinc-200 px-3 py-3"
                      key={note.kind}
                    >
                      <h3 className="text-sm font-black">{note.title}</h3>
                      <ul className="mt-2 space-y-1 text-xs leading-5 text-zinc-600">
                        {note.samples.slice(0, 6).map((sample) => (
                          <li key={sample}>{sample}</li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              ) : null}
            </div>
          </WorkspaceOptions>
        </section>
      ) : null}

      {status === "scanning" || status === "ocr" || status === "processing" ? (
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
          <ErrorState description={message} title="Privacy risk scan failed" />
        </div>
      ) : null}

      <div className="mt-7">
        <PrivacyNotice />
      </div>
      <MobileActionBar
        disabled={!canExport}
        label={exportLabel}
        onClick={() => void exportRedactedPdf()}
      />
    </div>
  );
}

function riskEvidence(kind: PrivacyRiskMatch["kind"]) {
  if (kind === "aadhaar") {
    return "Format and Verhoeff checksum matched. Ownership is not verified.";
  }
  if (kind === "card") {
    return "Card-number pattern and Luhn checksum matched. Ownership is not verified.";
  }
  if (["pan", "gst", "ifsc", "upi"].includes(kind)) {
    return "Identifier format matched in selectable text; review the page context.";
  }
  return "Pattern matched in selectable text; review the page context.";
}
