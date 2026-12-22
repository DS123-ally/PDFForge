"use client";
import { ChristmasDownloadCelebration } from "./christmas-download-celebration";
import { useLocalOperation } from "@/hooks/use-local-operation";
import { LocalJobControls } from "@/components/tools/local-job-controls";
import { FormFontPicker } from "./form-font-picker";
import { ContinueWithPdf } from "./continue-with-pdf";
import { EditorNavigationGuard } from "./editor-navigation-guard";
import { useEditHistory } from "@/hooks/use-edit-history";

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
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
} from "react";

import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { PdfViewer } from "@/components/pdf/pdf-viewer";
import {
  WorkspaceOptions,
  WorkspacePreview,
} from "@/components/tools/workspace-panels";
import { Button } from "@/components/ui/button";
import {
  annotatePdf,
  annotationLimits,
  normalizeAnnotationRect,
  validateAnnotationImage,
  type AnnotationRect,
  type PdfAnnotation,
} from "@/lib/pdf/annotate-pdf";
import { createDownload } from "@/lib/files/create-download";
import { createOutputName } from "@/lib/files/create-output-name";
import { destroyLoadingTask, getPdfJs } from "@/lib/pdf/pdfjs";
import { registerTemporaryCleanup } from "@/lib/privacy/temporary-data";

const fieldClass =
  "mt-1 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950";
const initialRect: AnnotationRect = {
  left: 10,
  top: 15,
  width: 40,
  height: 12,
};
type OverlayKind = PdfAnnotation["kind"];
type ImageAsset = {
  bytes: Uint8Array;
  mimeType: "image/png" | "image/jpeg";
  preview: string;
};

function subscribeHydration() {
  return () => {};
}

export function AnnotatePdfWorkspace({
  initialFile,
}: { initialFile?: File } = {}) {
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false,
  );
  const [source, setSource] = useState<File | null>(initialFile ?? null);
  const [customFont, setCustomFont] = useState<Uint8Array>();
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const {
    value: items,
    commit,
    reset: resetItems,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useEditHistory<PdfAnnotation[]>([], 20);
  const [kind, setKind] = useState<OverlayKind>("text");
  const [text, setText] = useState("");
  const [fontSize, setFontSize] = useState(18);
  const [color, setColor] = useState("#172554");
  const [rect, setRect] = useState(initialRect);
  const [asset, setAsset] = useState<ImageAsset | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [exported, setExported] = useState<{
    file: File;
    items: PdfAnnotation[];
    font?: Uint8Array;
  } | null>(null);
  const [draftPending, setDraftPending] = useState(false);
  const [draftKey, setDraftKey] = useState(0);
  const output =
    !draftPending &&
    exported &&
    exported.font === customFont &&
    exported.items.length === items.length &&
    items.every((item, index) => item === exported.items[index])
      ? exported.file
      : null;
  const hasOverlayChanges = items.length > 0 || Boolean(exported?.items.length);
  const unsaved = draftPending || (hasOverlayChanges && !output);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [clearSignal, setClearSignal] = useState(0);
  const exportController = useRef<AbortController | null>(null);
  const assetGeneration = useRef(0);
  const active = useRef(true);
  const sourceRef = useRef<File | null>(initialFile ?? null);

  const clear = useCallback(() => {
    exportController.current?.abort();
    assetGeneration.current += 1;
    sourceRef.current = null;
    setSource(null);
    setCustomFont(undefined);
    setPdf(null);
    resetItems([]);
    setSelected(null);
    setAsset(null);
    setKind("text");
    setRect(initialRect);
    setText("");
    setExported(null);
    setDraftPending(false);
    setBusy(false);
    setMessage("");
    setClearSignal((current) => current + 1);
  }, [resetItems]);

  useEffect(() => {
    active.current = true;
    const unregister = registerTemporaryCleanup(clear);
    return () => {
      active.current = false;
      assetGeneration.current += 1;
      exportController.current?.abort();
      unregister();
    };
  }, [clear]);

  const handleFiles = useCallback(
    (files: LocalUploadedFile[]) => {
      const nextSource = files[0]?.file ?? null;
      if (sourceRef.current === nextSource) return;
      const replacingDocument = sourceRef.current !== null;
      sourceRef.current = nextSource;
      exportController.current?.abort();
      setSource(nextSource);
      setPdf(null);
      resetItems([]);
      setExported(null);
      // A user can start typing or drawing while the first PDF is being checked.
      if (replacingDocument) {
        assetGeneration.current += 1;
        setDraftPending(false);
        setAsset(null);
        setSelected(null);
        setKind("text");
        setText("");
        setRect(initialRect);
      }
      setPage(1);
      setBusy(false);
      setMessage("");
    },
    [resetItems],
  );

  useEffect(() => {
    let cancelled = false;
    let loadingTask: PDFDocumentLoadingTask | null = null;
    if (!source) return;
    void (async () => {
      try {
        const pdfjs = await getPdfJs();
        const bytes = new Uint8Array(await source.arrayBuffer());
        if (cancelled) return;
        loadingTask = pdfjs.getDocument({
          data: bytes,
          disableAutoFetch: true,
          disableStream: true,
          useWorkerFetch: false,
        });
        const loaded = await loadingTask.promise;
        if (cancelled) return;
        if (loaded.numPages > annotationLimits.pages)
          throw new Error("Annotation supports PDFs with up to 300 pages.");
        setPdf(loaded);
      } catch (error) {
        if (!cancelled)
          setMessage(
            error instanceof Error && /300 pages/.test(error.message)
              ? error.message
              : "This PDF cannot be previewed. Unlock protected files first, or try repairing the PDF.",
          );
      }
    })();
    return () => {
      cancelled = true;
      destroyLoadingTask(loadingTask);
    };
  }, [source]);

  function markPlacementEdited() {
    if (
      selected ||
      kind === "highlight" ||
      (kind === "text" ? text.trim() : asset)
    )
      setDraftPending(true);
  }

  function discardDraft() {
    assetGeneration.current += 1;
    setSelected(null);
    setText("");
    setAsset(null);
    setRect(initialRect);
    setDraftPending(false);
    setDraftKey((value) => value + 1);
  }

  function selectItem(item: PdfAnnotation) {
    assetGeneration.current += 1;
    setDraftPending(false);
    setSelected(item.id);
    setKind(item.kind);
    setRect(item.rect);
    setPage(item.page);
    if (item.kind === "text") {
      setText(item.text);
      setFontSize(item.fontSize);
      setColor(item.color);
    }
    if (item.kind === "highlight") setColor(item.color);
    if (item.kind === "image" || item.kind === "signature")
      setAsset({
        bytes: item.bytes,
        mimeType: item.mimeType,
        preview: item.preview,
      });
  }

  function addOverlay() {
    if (!pdf || busy) return;
    if (kind === "text" && !text.trim()) {
      setMessage("Enter the text to add.");
      return;
    }
    if ((kind === "image" || kind === "signature") && !asset) {
      setMessage("Choose an image or create a signature first.");
      return;
    }
    if (!selected && items.length >= annotationLimits.overlays) {
      setMessage(
        "This document already has 200 overlays. Remove an overlay first.",
      );
      return;
    }
    const base = {
      id: selected ?? crypto.randomUUID(),
      page,
      rect: normalizeAnnotationRect(rect),
    };
    const item: PdfAnnotation =
      kind === "text"
        ? { ...base, kind, text, fontSize, color }
        : kind === "highlight"
          ? { ...base, kind, color, opacity: 0.3 }
          : { ...base, kind, ...asset! };
    commit(
      selected
        ? items.map((current) => (current.id === selected ? item : current))
        : [...items, item],
    );
    setSelected(null);
    setDraftPending(false);
    setMessage("Overlay added. Export to review the finished PDF.");
  }

  async function loadImage(file: File | undefined) {
    if (!file) return;
    const generation = ++assetGeneration.current;
    setAsset(null);
    try {
      const loaded = await imageAsset(file);
      if (active.current && generation === assetGeneration.current) {
        setAsset(loaded);
        setDraftPending(true);
        setMessage("");
      }
    } catch (error) {
      if (active.current && generation === assetGeneration.current)
        setMessage(
          error instanceof Error
            ? error.message
            : "This image could not be read.",
        );
    }
  }

  const job = useLocalOperation(source);
  async function exportPdf() {
    if (!source || !hasOverlayChanges || busy || job.busy || draftPending)
      return;
    if (!items.length) {
      // Removing every overlay restores the source bytes, including its original annotations.
      const name = createOutputName(source.name, { suffix: "annotated" });
      setExported({
        file: new File([source], name, { type: "application/pdf" }),
        items,
        font: customFont,
      });
      setMessage("All added overlays removed. Your updated PDF is ready.");
      return;
    }
    const controller = new AbortController();
    exportController.current = controller;
    setBusy(true);
    setMessage("Adding overlays locally…");
    try {
      const result = await job.run(
        [source],
        "annotation",
        async ({ checkpoint }) => {
          const buffer = await source.arrayBuffer();
          await checkpoint();
          return annotatePdf(new Uint8Array(buffer), items, {
            sourceName: source.name,
            signal: controller.signal,
            customFont,
          });
        },
        controller,
      );
      if (!result || controller.signal.aborted || !active.current) return;
      const buffer = result.bytes.slice().buffer as ArrayBuffer;
      setExported({
        items,
        font: customFont,
        file: new File([buffer], result.filename, { type: "application/pdf" }),
      });
      setMessage(
        "Export preview ready. Review every changed page before downloading.",
      );
    } catch (error) {
      if (!active.current || controller.signal.aborted) return;
      setMessage(
        error instanceof Error
          ? error.message
          : "The overlays could not be exported.",
      );
    } finally {
      if (exportController.current === controller && active.current)
        setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {unsaved && <EditorNavigationGuard />}
      <LocalJobControls job={job} onRetry={() => void exportPdf()} />
      {!initialFile && (
        <FileUploader
          acceptedTypes={["pdf"]}
          clearSignal={clearSignal}
          maxFileSizeBytes={annotationLimits.fileBytes}
          onFilesChange={handleFiles}
        />
      )}
      <WorkspaceOptions>
        <section
          className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4"
          aria-label="Annotation options"
        >
          <h2 className="text-lg font-semibold">Annotate and sign</h2>
          <FormFontPicker
            key={clearSignal}
            disabled={busy}
            onChange={setCustomFont}
          />
          <p className="text-sm leading-6 text-zinc-700">
            Highlights and text boxes do not remove original content. Use Redact
            PDF to remove sensitive information. Visual signatures do not verify
            identity or use certificates, and editing may invalidate existing
            digital signatures.
          </p>
          <label className="block text-sm font-medium">
            Overlay type
            <select
              className={fieldClass}
              disabled={!hydrated || busy}
              value={kind}
              onChange={(event) => {
                assetGeneration.current += 1;
                setKind(event.target.value as OverlayKind);
                setSelected(null);
                setAsset(null);
                setDraftPending(false);
                setColor(
                  event.target.value === "highlight" ? "#fde047" : "#172554",
                );
              }}
            >
              <option value="text">Text</option>
              <option value="highlight">Highlight</option>
              <option value="image">Image</option>
              <option value="signature">Visual signature</option>
            </select>
          </label>
          {kind === "text" ? (
            <>
              <label className="block text-sm font-medium">
                Overlay text
                <textarea
                  className={fieldClass}
                  maxLength={annotationLimits.textCharacters}
                  rows={3}
                  value={text}
                  onChange={(event) => {
                    setText(event.target.value);
                    setDraftPending(
                      Boolean(selected || event.target.value.trim()),
                    );
                  }}
                />
              </label>
              <p className="text-sm leading-6 text-zinc-700">
                Latin characters. For other scripts, upload an image. Export
                fits text inside its box.
              </p>
              <label className="block text-sm font-medium">
                Font size (points)
                <input
                  className={fieldClass}
                  type="number"
                  min={6}
                  max={96}
                  value={fontSize}
                  onChange={(event) => {
                    setFontSize(Number(event.target.value));
                    markPlacementEdited();
                  }}
                />
              </label>
            </>
          ) : null}
          {kind === "text" || kind === "highlight" ? (
            <label className="flex items-center justify-between text-sm font-medium">
              Overlay color
              <input
                aria-label="Overlay color"
                type="color"
                value={color}
                onChange={(event) => {
                  setColor(event.target.value);
                  markPlacementEdited();
                }}
              />
            </label>
          ) : null}
          {kind === "image" || kind === "signature" ? (
            <>
              <label className="block text-sm font-medium">
                {kind === "signature"
                  ? "Upload signature image"
                  : "Overlay image"}
                <input
                  className={fieldClass}
                  accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                  type="file"
                  onChange={(event) => {
                    void loadImage(event.target.files?.[0]);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
              <p className="text-sm text-zinc-700">
                PNG or JPEG, up to 10 MB and 16 megapixels. Images keep their
                proportions.
              </p>
              {asset ? (
                <p
                  className="text-xs font-medium text-emerald-700"
                  role="status"
                >
                  Image ready for placement
                </p>
              ) : null}
            </>
          ) : null}
          {kind === "signature" ? (
            <SignatureCreator
              key={draftKey}
              onDraftChange={(pending) =>
                setDraftPending(pending || Boolean(asset))
              }
              onCreate={(created) => {
                assetGeneration.current += 1;
                setAsset(created);
                setDraftPending(true);
                setMessage(
                  "Visual signature ready. Choose its box and add it.",
                );
              }}
              onError={setMessage}
            />
          ) : null}
          <fieldset className="space-y-3" disabled={!pdf || busy}>
            <legend className="text-sm font-semibold">Placement</legend>
            <p className="text-sm leading-6 text-zinc-700">
              Drag a box on the page or set its position below. Select an
              existing overlay to edit it.
            </p>
            <label className="block text-sm font-medium">
              Annotation page
              <select
                className={fieldClass}
                value={page}
                onChange={(event) => {
                  setPage(Number(event.target.value));
                  setSelected(null);
                }}
              >
                {Array.from({ length: pdf?.numPages ?? 1 }, (_, index) => (
                  <option key={index + 1} value={index + 1}>
                    Page {index + 1}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(["left", "top", "width", "height"] as const).map((key) => (
                <label className="text-sm font-medium capitalize" key={key}>
                  {key} %
                  <input
                    className={fieldClass}
                    type="number"
                    min={key === "left" || key === "top" ? 0 : 1}
                    max={100}
                    step={0.5}
                    value={Math.round(rect[key] * 10) / 10}
                    onChange={(event) => {
                      markPlacementEdited();
                      setRect((current) =>
                        normalizeAnnotationRect({
                          ...current,
                          [key]: Number(event.target.value),
                        }),
                      );
                    }}
                  />
                </label>
              ))}
            </div>
            <Button type="button" className="w-full" onClick={addOverlay}>
              {selected ? "Update overlay" : "Add overlay"}
            </Button>
          </fieldset>
          {draftPending && (
            <Button type="button" variant="secondary" onClick={discardDraft}>
              Discard pending overlay
            </Button>
          )}
          {selected ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setSelected(null)}
            >
              Add a new overlay
            </Button>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={!canUndo || busy || job.busy || draftPending}
              onClick={() => {
                undo();
                discardDraft();
              }}
            >
              Undo
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={!canRedo || busy || job.busy || draftPending}
              onClick={() => {
                redo();
                discardDraft();
              }}
            >
              Redo
            </Button>
            <Button
              type="button"
              disabled={!hasOverlayChanges || busy || !pdf || draftPending}
              onClick={() => void exportPdf()}
            >
              Export annotated PDF
            </Button>
            {busy ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  exportController.current?.abort();
                  setBusy(false);
                  setMessage(
                    "Export cancelled. Your overlays are still available.",
                  );
                }}
              >
                Cancel export
              </Button>
            ) : null}
          </div>
          <p className="text-sm leading-6 text-zinc-700">
            {items.length} / 200 overlays · Up to 300 pages · Original content
            stays in the PDF.
          </p>
          {message ? (
            <p
              className="rounded-lg bg-zinc-100 p-3 text-sm leading-6"
              role="status"
            >
              {message}
            </p>
          ) : null}
          {items.length ? (
            <ul
              className="max-h-64 space-y-2 overflow-auto"
              aria-label="Document overlays"
            >
              {items.map((item, index) => (
                <li
                  className="flex items-center gap-2 rounded-lg border border-zinc-200 p-2"
                  key={item.id}
                >
                  <button
                    className="min-w-0 flex-1 text-left text-xs font-medium"
                    type="button"
                    onClick={() => selectItem(item)}
                  >
                    Overlay {index + 1}: {item.kind}, page {item.page}
                  </button>
                  <button
                    aria-label={`Remove overlay ${index + 1}`}
                    className="rounded px-2 py-1 text-xs text-red-700 hover:bg-red-50"
                    disabled={busy}
                    onClick={() => {
                      commit(items.filter((entry) => entry.id !== item.id));
                      if (selected === item.id) setSelected(null);
                    }}
                    type="button"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <Button type="button" variant="secondary" onClick={clear}>
            Clear document and overlays
          </Button>
        </section>
      </WorkspaceOptions>
      <WorkspacePreview>
        <div className="space-y-5">
          {pdf ? (
            <AnnotationPage
              key={page}
              document={pdf}
              page={page}
              items={items}
              rect={rect}
              selected={selected}
              onRect={(value) => {
                setRect(value);
                markPlacementEdited();
              }}
              onSelect={selectItem}
            />
          ) : (
            <div className="rounded-xl border border-dashed border-zinc-300 p-10 text-center text-sm text-zinc-500">
              Choose a PDF to preview and place overlays.
            </div>
          )}
          {output ? (
            <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <h2 className="text-lg font-semibold">Annotated PDF ready</h2>
              <p className="my-3 text-sm">
                {items.length
                  ? `Added ${items.length} ${items.length === 1 ? "overlay" : "overlays"}.`
                  : "All added overlays have been removed."}{" "}
                Existing text, page content and metadata remain. Review the
                exported preview.
              </p>
              <ChristmasDownloadCelebration browserOnly result={output}>
                <Button
                  type="button"
                  onClick={() =>
                    createDownload(output, { filename: output.name })
                  }
                >
                  Download annotated PDF
                </Button>
              </ChristmasDownloadCelebration>
              <ContinueWithPdf file={output} />
              <PdfViewer file={output} />
            </section>
          ) : null}
        </div>
      </WorkspacePreview>
    </div>
  );
}

function AnnotationPage({
  document,
  page,
  items,
  rect,
  selected,
  onRect,
  onSelect,
}: {
  document: PDFDocumentProxy;
  page: number;
  items: PdfAnnotation[];
  rect: AnnotationRect;
  selected: string | null;
  onRect: (rect: AnnotationRect) => void;
  onSelect: (item: PdfAnnotation) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [dimensions, setDimensions] = useState({ width: 612, height: 792 });
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let task: RenderTask | undefined;
    const canvas = canvasRef.current;
    if (!canvas) return;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setReady(false);
      setError("");
      const pdfPage = await document.getPage(page);
      try {
        if (cancelled) return;
        const base = pdfPage.getViewport({ scale: 1 });
        const scale = Math.min(1.5, 2048 / Math.max(base.width, base.height));
        const viewport = pdfPage.getViewport({ scale });
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("Canvas unavailable");
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        setDimensions({ width: base.width, height: base.height });
        task = pdfPage.render({ canvas, canvasContext: context, viewport });
        await task.promise;
        if (!cancelled) setReady(true);
      } finally {
        pdfPage.cleanup();
      }
    })().catch(() => {
      if (!cancelled)
        setError(
          "This page could not be rendered. Choose another page or repair the PDF.",
        );
    });
    return () => {
      cancelled = true;
      task?.cancel();
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [document, page]);
  function point(event: ReactPointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(
        99,
        Math.max(0, ((event.clientX - bounds.left) / bounds.width) * 100),
      ),
      y: Math.min(
        99,
        Math.max(0, ((event.clientY - bounds.top) / bounds.height) * 100),
      ),
    };
  }
  return (
    <section className="rounded-xl border border-zinc-200 bg-zinc-100 p-3">
      <h2 className="mb-3 text-sm font-semibold">
        Page {page} · Overlay placement preview
      </h2>
      {error ? (
        <p role="alert" className="mb-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      <div
        aria-label="Annotation placement page"
        className="relative mx-auto max-w-3xl touch-none overflow-hidden bg-white shadow-sm"
        style={{
          aspectRatio: `${dimensions.width}/${dimensions.height}`,
          containerType: "inline-size",
        }}
        onPointerDown={(event) => {
          if (
            !ready ||
            event.button !== 0 ||
            (event.target as HTMLElement).closest("button")
          )
            return;
          start.current = point(event);
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!start.current) return;
          const end = point(event);
          onRect(
            normalizeAnnotationRect({
              left: Math.min(start.current.x, end.x),
              top: Math.min(start.current.y, end.y),
              width: Math.abs(end.x - start.current.x),
              height: Math.abs(end.y - start.current.y),
            }),
          );
        }}
        onPointerUp={() => {
          start.current = null;
        }}
        onPointerCancel={() => {
          start.current = null;
        }}
      >
        <canvas
          aria-label={`Annotation preview page ${page}`}
          className="block w-full"
          ref={canvasRef}
        />
        {ready
          ? items
              .filter((item) => item.page === page)
              .map((item) => (
                <button
                  type="button"
                  aria-label={`Select ${item.kind} overlay`}
                  onClick={() => onSelect(item)}
                  className={`absolute overflow-hidden border ${selected === item.id ? "border-blue-600 ring-2 ring-blue-500" : "border-transparent hover:border-blue-400"}`}
                  key={item.id}
                  style={{
                    left: `${item.rect.left}%`,
                    top: `${item.rect.top}%`,
                    width: `${item.rect.width}%`,
                    height: `${item.rect.height}%`,
                    textAlign: "left",
                    background:
                      item.kind === "highlight" ? item.color + "4d" : undefined,
                  }}
                >
                  {item.kind === "text" ? (
                    <span
                      className="block whitespace-pre-wrap"
                      style={{
                        color: item.color,
                        fontFamily: "Arial, sans-serif",
                        fontSize: `${(item.fontSize / dimensions.width) * 100}cqw`,
                        lineHeight: 1.2,
                        overflowWrap: "anywhere",
                      }}
                    >
                      {item.text}
                    </span>
                  ) : item.kind === "image" || item.kind === "signature" ? (
                    <svg className="size-full">
                      <image
                        href={item.preview}
                        width="100%"
                        height="100%"
                        preserveAspectRatio="xMidYMid meet"
                      />
                    </svg>
                  ) : null}
                </button>
              ))
          : null}
        {ready ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute border-2 border-dashed border-blue-500 bg-blue-500/5"
            style={{
              left: `${rect.left}%`,
              top: `${rect.top}%`,
              width: `${rect.width}%`,
              height: `${rect.height}%`,
            }}
          />
        ) : null}
      </div>
      <p className="mt-3 text-sm leading-6 text-zinc-700">
        Placement preview. Text may shrink to fit on export; review the finished
        PDF below.
      </p>
    </section>
  );
}

function SignatureCreator({
  onCreate,
  onDraftChange,
  onError,
}: {
  onCreate: (asset: ImageAsset) => void;
  onDraftChange: (pending: boolean) => void;
  onError: (message: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const hasInk = useRef(false);
  const [name, setName] = useState("");
  function draw(event: ReactPointerEvent<HTMLCanvasElement>, begin: boolean) {
    const canvas = event.currentTarget;
    const context = canvas.getContext("2d");
    if (!context) return;
    const bounds = canvas.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width) * canvas.width;
    const y = ((event.clientY - bounds.top) / bounds.height) * canvas.height;
    context.strokeStyle = "#172554";
    context.lineWidth = 4;
    context.lineCap = "round";
    context.lineJoin = "round";
    if (begin) {
      context.beginPath();
      context.moveTo(x, y);
    } else {
      context.lineTo(x, y);
      context.stroke();
      onDraftChange(true);
      hasInk.current = true;
    }
  }
  function useDrawing() {
    const canvas = canvasRef.current;
    if (!canvas || !hasInk.current) {
      onError("Draw a signature before using it.");
      return;
    }
    onCreate(assetFromCanvas(canvas));
  }
  function useTyped() {
    if (!name.trim()) {
      onError("Type a name for the visual signature.");
      return;
    }
    const canvas = window.document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 220;
    const context = canvas.getContext("2d");
    if (!context) {
      onError("This browser cannot create a signature image.");
      return;
    }
    context.fillStyle = "#172554";
    context.font = "italic 96px cursive";
    context.textBaseline = "middle";
    context.fillText(name.trim(), 20, 110, 960);
    onCreate(assetFromCanvas(canvas));
    canvas.width = 0;
  }
  return (
    <fieldset className="space-y-3 rounded-xl border border-zinc-200 p-3">
      <legend className="text-sm font-medium">Create a visual signature</legend>
      <label className="block text-sm font-medium">
        Signature name
        <input
          className={fieldClass}
          maxLength={100}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            onDraftChange(Boolean(event.target.value.trim() || hasInk.current));
          }}
        />
      </label>
      <Button type="button" variant="secondary" onClick={useTyped}>
        Use typed signature
      </Button>
      <p className="text-sm text-zinc-700">
        Or draw with a mouse, pen or finger.
      </p>
      <canvas
        ref={canvasRef}
        width={900}
        height={260}
        aria-label="Draw a visual signature"
        className="w-full touch-none rounded-lg border border-zinc-300 bg-white"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          drawing.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          draw(event, true);
        }}
        onPointerMove={(event) => {
          if (drawing.current) draw(event, false);
        }}
        onPointerUp={() => {
          drawing.current = false;
        }}
        onPointerCancel={() => {
          drawing.current = false;
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={useDrawing}>
          Use drawn signature
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            const canvas = canvasRef.current;
            canvas
              ?.getContext("2d")
              ?.clearRect(0, 0, canvas.width, canvas.height);
            hasInk.current = false;
            onDraftChange(Boolean(name.trim()));
          }}
        >
          Clear drawing
        </Button>
      </div>
    </fieldset>
  );
}

function assetFromCanvas(canvas: HTMLCanvasElement): ImageAsset {
  const preview = canvas.toDataURL("image/png");
  const binary = atob(preview.split(",")[1]);
  return {
    preview,
    mimeType: "image/png",
    bytes: Uint8Array.from(binary, (character) => character.charCodeAt(0)),
  };
}

async function imageAsset(file: File): Promise<ImageAsset> {
  if (file.size > annotationLimits.imageBytes)
    throw new Error("Choose a PNG or JPEG smaller than 10 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType =
    file.type === "image/png" || file.name.toLowerCase().endsWith(".png")
      ? "image/png"
      : "image/jpeg";
  validateAnnotationImage(bytes, mimeType);
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = window.document.createElement("canvas");
    const scale = Math.min(
      1,
      1600 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot prepare the image.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const asset = assetFromCanvas(canvas);
    canvas.width = 0;
    validateAnnotationImage(asset.bytes, asset.mimeType);
    return asset;
  } finally {
    URL.revokeObjectURL(url);
  }
}
