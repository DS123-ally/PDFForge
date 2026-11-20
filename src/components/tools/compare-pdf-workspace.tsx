"use client";
import { useLocalOperation } from "@/hooks/use-local-operation";
import { LocalJobControls } from "@/components/tools/local-job-controls";

import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  RenderTask,
} from "pdfjs-dist";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
  type UIEvent,
} from "react";

import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { PrivacyNotice } from "@/components/pdf/privacy-notice";
import {
  WorkspaceOptions,
  WorkspacePreview,
} from "@/components/tools/workspace-panels";
import { Button } from "@/components/ui/button";
import {
  comparePdfDocuments,
  correctComparisonMatch,
  resetComparisonMatches,
  PdfComparisonError,
  type ComparedPage,
  type PdfComparison,
} from "@/lib/pdf/compare-pdf";
import { pageMatchChoices } from "@/lib/pdf/scan-page-alignment";
import { getPdfJs } from "@/lib/pdf/pdfjs";
import { registerTemporaryCleanup } from "@/lib/privacy/temporary-data";

const fieldClass =
  "mt-2 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm";
const statusLabels: Record<ComparedPage["status"], string> = {
  "text-unchanged": "Text unchanged",
  "text-changed": "Text changed",
  added: "Added page",
  removed: "Removed page",
  "not-checked": "Text not checked",
};

function pagePairLabel({ leftPageNumber, rightPageNumber }: ComparedPage) {
  if (leftPageNumber === null) return `Revised page ${rightPageNumber}`;
  if (rightPageNumber === null) return `Original page ${leftPageNumber}`;
  if (leftPageNumber === rightPageNumber) return `Page ${leftPageNumber}`;
  return `Original page ${leftPageNumber} · Revised page ${rightPageNumber}`;
}

function differenceLabel(page: ComparedPage) {
  return page.matchedBy === "body-text"
    ? "Page label changed"
    : statusLabels[page.status];
}

function needsPairReview(result: PdfComparison, page: ComparedPage) {
  return (
    page.matchedBy === "possible-thumbnail" ||
    (page.matchedBy === "order" &&
      pageMatchChoices(result.alignment, result.corrections, page) !== null)
  );
}

export function ComparePdfWorkspace() {
  const [left, setLeft] = useState<File | null>(null);
  const [right, setRight] = useState<File | null>(null);
  const job = useLocalOperation(left, right);
  const [result, setResult] = useState<PdfComparison | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [rowNumber, setRowNumber] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [syncScroll, setSyncScroll] = useState(true);
  const [clearSignal, setClearSignal] = useState(0);
  const controller = useRef<AbortController | null>(null);
  const leftScroll = useRef<HTMLDivElement>(null);
  const rightScroll = useRef<HTMLDivElement>(null);
  const leftPdf = useLocalPdf(left);
  const rightPdf = useLocalPdf(right);
  const leftCount = leftPdf.document?.numPages ?? 0;
  const rightCount = rightPdf.document?.numPages ?? 0;
  const rowCount = result?.pages.length ?? Math.max(leftCount, rightCount);
  const row = Math.min(rowNumber, Math.max(1, rowCount));
  const currentDiff = result?.pages[row - 1];
  const choices =
    result && currentDiff
      ? pageMatchChoices(result.alignment, result.corrections, currentDiff)
      : null;
  const counterpart =
    choices?.other === "leftPageNumber" ? "original" : "revised";
  const leftPreviewPage = currentDiff
    ? currentDiff.leftPageNumber
    : row <= leftCount
      ? row
      : null;
  const rightPreviewPage = currentDiff
    ? currentDiff.rightPageNumber
    : row <= rightCount
      ? row
      : null;

  const resetResult = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    setBusy(false);
    setResult(null);
    setError("");
    setMessage("");
    setRowNumber(1);
  }, []);
  const onLeft = useCallback(
    (files: LocalUploadedFile[]) => {
      resetResult();
      setLeft(files[0]?.file ?? null);
    },
    [resetResult],
  );
  const onRight = useCallback(
    (files: LocalUploadedFile[]) => {
      resetResult();
      setRight(files[0]?.file ?? null);
    },
    [resetResult],
  );

  useEffect(() => {
    const unregister = registerTemporaryCleanup(() => {
      resetResult();
      setLeft(null);
      setRight(null);
      setClearSignal((current) => current + 1);
    });
    return () => {
      unregister();
      controller.current?.abort();
    };
  }, [resetResult]);

  async function compare() {
    if (
      !leftPdf.document ||
      !rightPdf.document ||
      busy ||
      job.busy ||
      !left ||
      !right
    )
      return;
    const active = new AbortController();
    controller.current?.abort();
    controller.current = active;
    setBusy(true);
    setResult(null);
    setError("");
    setMessage("");
    try {
      const comparison = await job.run(
        [left, right],
        "compare",
        ({ signal, report }) =>
          comparePdfDocuments(leftPdf.document!, rightPdf.document!, {
            signal,
            onProgress: (completed, total, phase) =>
              report(
                completed,
                total,
                phase === "reading"
                  ? `Reading document text: ${completed} of ${total} pages`
                  : phase === "thumbnails"
                    ? `Checking scan thumbnails · ${completed} of ${total} pages`
                    : `Comparing aligned pages: ${completed} of ${total}`,
              ),
          }),
        active,
      );
      if (!comparison) return;
      if (!active.signal.aborted) {
        setRowNumber(1);
        setResult(comparison);
        setMessage(
          "Comparison complete. Review both rendered pages for visual changes.",
        );
      }
    } catch (caught) {
      if (!active.signal.aborted)
        setError(
          caught instanceof PdfComparisonError
            ? caught.message
            : "These PDFs could not be compared. Try smaller, readable PDF files.",
        );
    } finally {
      if (controller.current === active) {
        setBusy(false);
        controller.current = null;
      }
    }
  }

  function showUpdatedMatch(updated: PdfComparison) {
    if (!currentDiff) return;
    const side =
      currentDiff.leftPageNumber === null
        ? "rightPageNumber"
        : "leftPageNumber";
    const index = updated.pages.findIndex((p) => p[side] === currentDiff[side]);
    setResult(updated);
    setRowNumber(index + 1);
  }

  function synchronize(
    event: UIEvent<HTMLDivElement>,
    other: RefObject<HTMLDivElement | null>,
  ) {
    if (!syncScroll || !other.current) return;
    const source = event.currentTarget;
    const target = other.current;
    const top =
      (source.scrollTop /
        Math.max(1, source.scrollHeight - source.clientHeight)) *
      (target.scrollHeight - target.clientHeight);
    const leftOffset =
      (source.scrollLeft /
        Math.max(1, source.scrollWidth - source.clientWidth)) *
      (target.scrollWidth - target.clientWidth);
    if (Math.abs(target.scrollTop - top) > 1) target.scrollTop = top;
    if (Math.abs(target.scrollLeft - leftOffset) > 1)
      target.scrollLeft = leftOffset;
  }

  const counts = {
    added: 0,
    removed: 0,
    "text-changed": 0,
    "text-unchanged": 0,
    "not-checked": 0,
  };
  let labelChanges = 0;
  for (const entry of result?.pages ?? []) {
    counts[entry.status]++;
    if (entry.matchedBy === "body-text") labelChanges++;
  }

  return (
    <div className="space-y-5">
      <LocalJobControls job={job} onRetry={() => void compare()} />
      <div className="grid min-w-0 gap-5 md:grid-cols-2">
        <section aria-label="Original PDF">
          <h2 className="mb-3 text-base font-semibold">Original PDF</h2>
          <FileUploader
            acceptedTypes={["pdf"]}
            clearSignal={clearSignal}
            maxFileSizeBytes={50 * 1024 * 1024}
            onFilesChange={onLeft}
          />
        </section>
        <section aria-label="Revised PDF">
          <h2 className="mb-3 text-base font-semibold">Revised PDF</h2>
          <FileUploader
            acceptedTypes={["pdf"]}
            clearSignal={clearSignal}
            maxFileSizeBytes={50 * 1024 * 1024}
            onFilesChange={onRight}
          />
        </section>
      </div>

      <WorkspaceOptions>
        <div className="space-y-4">
          <h2 className="font-semibold">Comparison options</h2>
          <p className="text-sm leading-6 text-zinc-600">
            Compare aligns pages by text and uses thumbnails to suggest matches
            for scans. You can adjust a scan match in the results. Up to 200
            pages and 50 MB per PDF.
          </p>
          <Button
            disabled={
              !leftPdf.document || !rightPdf.document || busy || job.busy
            }
            onClick={() => void compare()}
            type="button"
          >
            Compare PDFs
          </Button>
          {busy ? (
            <Button
              onClick={() => {
                controller.current?.abort();
                controller.current = null;
                setBusy(false);
                setMessage("Comparison cancelled.");
              }}
              type="button"
              variant="secondary"
            >
              Cancel comparison
            </Button>
          ) : null}
          <label className="flex items-center gap-2 text-sm">
            <input
              checked={syncScroll}
              onChange={(event) => setSyncScroll(event.target.checked)}
              type="checkbox"
            />
            Synchronize scrolling
          </label>
          <label className="block text-sm font-medium">
            Preview zoom
            <select
              className={fieldClass}
              onChange={(event) => setZoom(Number(event.target.value))}
              value={zoom}
            >
              <option value={0.75}>75%</option>
              <option value={1}>100%</option>
              <option value={1.5}>150%</option>
              <option value={2}>200%</option>
            </select>
          </label>
          {rowCount > 0 ? (
            <label className="block text-sm font-medium">
              Compare page
              <select
                aria-label="Compare page"
                className={fieldClass}
                onChange={(event) => setRowNumber(Number(event.target.value))}
                value={row}
              >
                {Array.from({ length: rowCount }, (_, index) => (
                  <option key={index + 1} value={index + 1}>
                    {result
                      ? `${pagePairLabel(result.pages[index])} — ${differenceLabel(result.pages[index])}${needsPairReview(result, result.pages[index]) ? " · Review match" : ""}`
                      : `Page ${index + 1}`}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <p className="text-sm leading-6 text-zinc-700">
            Word differences use selectable text. Review the previews for
            changes to scanned text, pictures, forms and layout.
          </p>
        </div>
      </WorkspaceOptions>

      <WorkspacePreview>
        <div className="min-w-0 space-y-4">
          {leftPdf.loading || rightPdf.loading ? (
            <p role="status">Opening PDF previews locally…</p>
          ) : null}
          {leftPdf.error || rightPdf.error || error ? (
            <p
              className="rounded-lg bg-red-50 p-4 text-sm text-red-800"
              role="alert"
            >
              {leftPdf.error || rightPdf.error || error}
            </p>
          ) : null}
          {message ? (
            <p className="text-sm leading-6 text-zinc-700" role="status">
              {message}
            </p>
          ) : null}
          {rowCount > 0 ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  disabled={row <= 1}
                  onClick={() => setRowNumber(row - 1)}
                  type="button"
                  variant="secondary"
                >
                  Previous page
                </Button>
                <span className="text-sm font-medium">
                  {result ? "Comparison" : "Page"} {row} of {rowCount}
                </span>
                <Button
                  disabled={row >= rowCount}
                  onClick={() => setRowNumber(row + 1)}
                  type="button"
                  variant="secondary"
                >
                  Next page
                </Button>
              </div>
              <div className="grid min-w-0 gap-4 md:grid-cols-2">
                <ComparisonPreview
                  document={leftPdf.document}
                  label="Original"
                  onScroll={(event) => synchronize(event, rightScroll)}
                  pageNumber={leftPreviewPage}
                  scrollRef={leftScroll}
                  zoom={zoom}
                />
                <ComparisonPreview
                  document={rightPdf.document}
                  label="Revised"
                  onScroll={(event) => synchronize(event, leftScroll)}
                  pageNumber={rightPreviewPage}
                  scrollRef={rightScroll}
                  zoom={zoom}
                />
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-zinc-300 p-10 text-center text-sm text-zinc-600">
              Choose an original and revised PDF to compare text and view pages
              side by side.
            </div>
          )}
          {result ? (
            <section
              aria-label="Text comparison results"
              className="rounded-xl border border-zinc-200 bg-white p-4"
            >
              <h2 className="text-lg font-semibold">Text comparison results</h2>
              <p className="mt-2 text-sm leading-6">
                {counts.added} added · {counts.removed} removed ·{" "}
                {counts["text-changed"]} with changed text ·{" "}
                {counts["text-unchanged"]} with unchanged text ·{" "}
                {counts["not-checked"]} not checked
              </p>
              {labelChanges > 0 ? (
                <p className="text-sm leading-6">
                  Only the page label changed in the extracted text on{" "}
                  {labelChanges} {labelChanges === 1 ? "page" : "pages"}.
                </p>
              ) : null}
              {result.corrections.length > 0 && (
                <button
                  type="button"
                  className="min-h-10 text-sm font-semibold underline"
                  onClick={() => {
                    showUpdatedMatch(resetComparisonMatches(result));
                    setMessage("Automatic page matches restored.");
                  }}
                >
                  Reset page matches
                </button>
              )}
              {currentDiff ? (
                <>
                  <h3 className="mt-4 text-sm font-semibold">
                    {pagePairLabel(currentDiff)}: {differenceLabel(currentDiff)}
                    {currentDiff.dimensionsChanged
                      ? " · Page dimensions changed"
                      : ""}
                  </h3>
                  {currentDiff.status === "not-checked" ? (
                    <p className="mt-2 text-sm text-amber-900">
                      One or both pages have no selectable text, so no text
                      equality conclusion is available. Review the scans side by
                      side.
                    </p>
                  ) : null}
                  {currentDiff.matchedBy === "thumbnail" && (
                    <p className="mt-2 text-sm">
                      Suggested match based on similar page thumbnails.
                    </p>
                  )}
                  {currentDiff.matchedBy === "possible-thumbnail" && (
                    <p className="mt-2 text-sm text-amber-900">
                      Uncertain thumbnail match. Check the previews and choose
                      the corresponding page.
                    </p>
                  )}
                  {currentDiff.matchedBy === "manual" && (
                    <p className="mt-2 text-sm">Page pairing set by you.</p>
                  )}
                  {currentDiff.matchedBy === "order" &&
                  (choices || currentDiff.status === "text-changed") ? (
                    <p className="mt-2 text-sm text-zinc-700">
                      Paired by position. Check the previews to confirm they
                      correspond.
                    </p>
                  ) : null}
                  {choices && (
                    <form
                      key={`${row}-${currentDiff.leftPageNumber}-${currentDiff.rightPageNumber}-${result.corrections.length}`}
                      className="mt-3 flex flex-wrap items-end gap-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const value = new FormData(event.currentTarget).get(
                          "target",
                        );
                        if (typeof value !== "string") return;
                        showUpdatedMatch(
                          correctComparisonMatch(
                            result,
                            currentDiff,
                            value === "" ? null : Number(value),
                          ),
                        );
                        setMessage("Page match updated.");
                      }}
                    >
                      <label className="min-w-0 text-sm font-medium">
                        {choices.side === "leftPageNumber"
                          ? `Match original page ${choices.source} to`
                          : `Match revised page ${choices.source} to`}
                        <select
                          className={fieldClass}
                          name="target"
                          defaultValue={currentDiff[choices.other] ?? ""}
                        >
                          <option value="">
                            No corresponding {counterpart} page
                          </option>
                          {Array.from(
                            {
                              length: Math.max(
                                0,
                                choices.last - choices.first + 1,
                              ),
                            },
                            (_, index) => {
                              const number = choices.first + index;
                              return (
                                <option key={number} value={number}>
                                  {counterpart === "original"
                                    ? "Original"
                                    : "Revised"}{" "}
                                  page {number}
                                </option>
                              );
                            },
                          )}
                        </select>
                      </label>
                      <Button type="submit" variant="secondary">
                        Apply page match
                      </Button>
                    </form>
                  )}
                  {currentDiff.status === "text-unchanged" ? (
                    <p className="mt-2 text-sm text-zinc-700">
                      Extracted text is unchanged. Graphics and other document
                      content may still differ.
                    </p>
                  ) : null}
                  {currentDiff.limited ? (
                    <p className="mt-2 text-sm text-amber-900">
                      This page has a large text change. Complete before/after
                      text is shown instead of a word-level diff.
                    </p>
                  ) : null}
                  {currentDiff.status !== "not-checked" && (
                    <>
                      <p className="mt-3 text-sm text-zinc-700">
                        Removed text is struck through. Added text is
                        underlined.
                      </p>
                      <div
                        className="mt-3 max-h-80 overflow-auto rounded-lg bg-zinc-50 p-4 text-sm leading-7 break-words whitespace-pre-wrap"
                        data-testid="comparison-text-diff"
                      >
                        {currentDiff.diff.map((part, index) =>
                          part.kind === "removed" ? (
                            <del
                              className="bg-red-100 text-red-900"
                              key={index}
                            >
                              {part.text}
                            </del>
                          ) : part.kind === "added" ? (
                            <ins
                              className="bg-emerald-100 text-emerald-900"
                              key={index}
                            >
                              {part.text}
                            </ins>
                          ) : (
                            <span key={index}>{part.text}</span>
                          ),
                        )}
                        {!currentDiff.diff.length
                          ? "No selectable text."
                          : null}
                      </div>
                    </>
                  )}
                </>
              ) : null}
            </section>
          ) : null}
        </div>
      </WorkspacePreview>
      <PrivacyNotice />
    </div>
  );
}

function useLocalPdf(file: File | null) {
  const [state, setState] = useState<{
    file: File | null;
    document: PDFDocumentProxy | null;
    loading: boolean;
    error: string;
  }>({ file: null, document: null, loading: false, error: "" });
  useEffect(() => {
    let cancelled = false;
    let task: PDFDocumentLoadingTask | null = null;
    if (!file)
      queueMicrotask(() => {
        if (!cancelled)
          setState({ file: null, document: null, loading: false, error: "" });
      });
    if (file)
      void (async () => {
        try {
          const pdfjs = await getPdfJs();
          const bytes = new Uint8Array(await file.arrayBuffer());
          if (cancelled) return;
          task = pdfjs.getDocument({
            data: bytes,
            disableAutoFetch: true,
            disableStream: true,
            useWorkerFetch: false,
          });
          const document = await task.promise;
          if (document.numPages > 200)
            throw new PdfComparisonError(
              "Compare supports up to 200 pages per PDF. Split larger documents first.",
            );
          if (!cancelled)
            setState({ file, document, loading: false, error: "" });
        } catch (caught) {
          if (task) {
            void task.destroy().catch(() => {});
            task = null;
          }
          if (!cancelled)
            setState({
              file,
              document: null,
              loading: false,
              error:
                caught instanceof PdfComparisonError
                  ? caught.message
                  : "A PDF could not be opened. Choose readable PDFs without password protection.",
            });
        }
      })();
    return () => {
      cancelled = true;
      if (task) void task.destroy().catch(() => {});
    };
  }, [file]);
  return state.file === file
    ? state
    : { document: null, loading: Boolean(file), error: "" };
}

function ComparisonPreview({
  document,
  label,
  onScroll,
  pageNumber,
  scrollRef,
  zoom,
}: {
  document: PDFDocumentProxy | null;
  label: string;
  onScroll: (event: UIEvent<HTMLDivElement>) => void;
  pageNumber: number | null;
  scrollRef: RefObject<HTMLDivElement | null>;
  zoom: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState("Rendering page…");
  const available =
    document && pageNumber !== null && pageNumber <= document.numPages;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (
      !canvas ||
      !document ||
      pageNumber === null ||
      pageNumber > document.numPages
    )
      return;
    let cancelled = false;
    let task: RenderTask | null = null;
    void (async () => {
      let page;
      const renderCanvas = canvas.ownerDocument.createElement("canvas");
      try {
        page = await document.getPage(pageNumber);
        if (cancelled) return;
        setState("Rendering page…");
        const initial = page.getViewport({ scale: zoom });
        const cap = Math.min(
          1,
          Math.sqrt(3_000_000 / (initial.width * initial.height)),
          5000 / Math.max(initial.width, initial.height),
        );
        const viewport = page.getViewport({ scale: zoom * cap });
        const context = renderCanvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("Canvas unavailable");
        renderCanvas.width = Math.max(1, Math.floor(viewport.width));
        renderCanvas.height = Math.max(1, Math.floor(viewport.height));
        task = page.render({
          canvas: renderCanvas,
          canvasContext: context,
          viewport,
        });
        await task.promise;
        if (!cancelled) {
          canvas.width = renderCanvas.width;
          canvas.height = renderCanvas.height;
          const displayContext = canvas.getContext("2d", { alpha: false });
          if (!displayContext) throw new Error("Canvas unavailable");
          displayContext.drawImage(renderCanvas, 0, 0);
          setState("");
        }
      } catch {
        if (!cancelled)
          setState("This page could not be rendered. Try another page.");
      } finally {
        renderCanvas.width = 0;
        renderCanvas.height = 0;
        page?.cleanup();
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [document, pageNumber, zoom]);
  return (
    <section className="min-w-0" aria-label={`${label} page preview`}>
      <h3 className="mb-2 text-sm font-semibold">
        {label}
        {available ? ` · Page ${pageNumber}` : ""}
      </h3>
      <div
        aria-label={`${label} scrollable preview`}
        className="h-[28rem] min-w-0 overflow-auto rounded-lg border border-zinc-200 bg-zinc-100 p-3"
        onScroll={onScroll}
        ref={scrollRef}
        tabIndex={0}
      >
        {available ? (
          <>
            {state ? (
              <p className="mb-2 text-sm" role="status">
                {state}
              </p>
            ) : null}
            <canvas
              aria-label={`${label} rendered PDF page ${pageNumber}`}
              className="mx-auto bg-white shadow-sm"
              ref={canvasRef}
            />
          </>
        ) : (
          <p className="p-4 text-sm text-zinc-600">
            {document
              ? `No corresponding ${label.toLowerCase()} page.`
              : `Choose the ${label.toLowerCase()} PDF to preview it.`}
          </p>
        )}
      </div>
    </section>
  );
}
