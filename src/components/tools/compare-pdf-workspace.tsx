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
  PdfComparisonError,
  type ComparedPage,
  type PdfComparison,
} from "@/lib/pdf/compare-pdf";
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

export function ComparePdfWorkspace() {
  const [left, setLeft] = useState<File | null>(null);
  const [right, setRight] = useState<File | null>(null);
  const job = useLocalOperation(left, right);
  const [result, setResult] = useState<PdfComparison | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pageNumber, setPageNumber] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [syncScroll, setSyncScroll] = useState(true);
  const [clearSignal, setClearSignal] = useState(0);
  const controller = useRef<AbortController | null>(null);
  const leftScroll = useRef<HTMLDivElement>(null);
  const rightScroll = useRef<HTMLDivElement>(null);
  const leftPdf = useLocalPdf(left);
  const rightPdf = useLocalPdf(right);
  const totalPages = Math.max(
    leftPdf.document?.numPages ?? 0,
    rightPdf.document?.numPages ?? 0,
  );
  const selectedPage = Math.min(pageNumber, Math.max(1, totalPages));

  const resetResult = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    setBusy(false);
    setResult(null);
    setError("");
    setMessage("");
    setPageNumber(1);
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
    setMessage("Reading document text locally…");
    try {
      const comparison = await job.run(
        [left, right],
        "compare",
        () =>
          comparePdfDocuments(leftPdf.document!, rightPdf.document!, {
            signal: active.signal,
            onProgress: (completed, total) => {
              if (!active.signal.aborted)
                setMessage(`Compared ${completed} of ${total} pages`);
            },
          }),
        active,
      );
      if (!comparison) return;
      if (!active.signal.aborted) {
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

  const currentDiff = result?.pages[selectedPage - 1];
  const changed =
    result?.pages.filter(
      (entry) =>
        entry.status === "text-changed" ||
        entry.status === "added" ||
        entry.status === "removed",
    ).length ?? 0;
  const unchecked =
    result?.pages.filter((entry) => entry.status === "not-checked").length ?? 0;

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
            Compare matching page numbers using selectable text. Pages are not
            automatically aligned when pages are inserted or reordered. Up to
            200 pages and 50 MB per PDF.
          </p>
          <Button
            disabled={!leftPdf.document || !rightPdf.document || busy}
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
          {totalPages > 0 ? (
            <label className="block text-sm font-medium">
              Compare page
              <select
                aria-label="Compare page"
                className={fieldClass}
                onChange={(event) => setPageNumber(Number(event.target.value))}
                value={selectedPage}
              >
                {Array.from({ length: totalPages }, (_, index) => (
                  <option key={index + 1} value={index + 1}>
                    Page {index + 1}
                    {result
                      ? ` — ${statusLabels[result.pages[index].status]}`
                      : ""}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <p className="text-sm leading-6 text-zinc-700">
            Text checks cannot establish visual identity. Images, annotations,
            forms, hidden content, and scanned text are not compared. No OCR
            runs in this tool. Review the previews manually.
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
          {totalPages > 0 ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  disabled={selectedPage <= 1}
                  onClick={() => setPageNumber(selectedPage - 1)}
                  type="button"
                  variant="secondary"
                >
                  Previous page
                </Button>
                <span className="text-sm font-medium">
                  Page {selectedPage} of {totalPages}
                </span>
                <Button
                  disabled={selectedPage >= totalPages}
                  onClick={() => setPageNumber(selectedPage + 1)}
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
                  pageNumber={selectedPage}
                  scrollRef={leftScroll}
                  zoom={zoom}
                />
                <ComparisonPreview
                  document={rightPdf.document}
                  label="Revised"
                  onScroll={(event) => synchronize(event, leftScroll)}
                  pageNumber={selectedPage}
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
                {changed} pages with text changes or added/removed pages.{" "}
                {unchecked} pages with text not checked.
              </p>
              {currentDiff ? (
                <>
                  <h3 className="mt-4 text-sm font-semibold">
                    Page {selectedPage}: {statusLabels[currentDiff.status]}
                    {currentDiff.dimensionsChanged
                      ? " · Page dimensions changed"
                      : ""}
                  </h3>
                  {currentDiff.status === "not-checked" ? (
                    <p className="mt-2 text-sm text-amber-900">
                      One or both pages have no selectable text. This may be a
                      scan or blank page. Compare the rendered pages; no text
                      equality conclusion is available.
                    </p>
                  ) : null}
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
                  <p className="mt-3 text-sm text-zinc-700">
                    Removed text is struck through. Added text is underlined.
                  </p>
                  <div
                    className="mt-3 max-h-80 overflow-auto rounded-lg bg-zinc-50 p-4 text-sm leading-7 break-words whitespace-pre-wrap"
                    data-testid="comparison-text-diff"
                  >
                    {currentDiff.diff.map((part, index) =>
                      part.kind === "removed" ? (
                        <del className="bg-red-100 text-red-900" key={index}>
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
                    {!currentDiff.diff.length ? "No selectable text." : null}
                  </div>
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
  pageNumber: number;
  scrollRef: RefObject<HTMLDivElement | null>;
  zoom: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState("Rendering page…");
  const available = document && pageNumber <= document.numPages;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !document || pageNumber > document.numPages) return;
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
        {label} · Page {pageNumber}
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
            No {label.toLowerCase()} page {pageNumber}.
          </p>
        )}
      </div>
    </section>
  );
}
