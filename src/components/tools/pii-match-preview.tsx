"use client";
import { boundedRenderScale } from "@/lib/performance/resource-limits";

import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState, type PointerEvent } from "react";

import type { PiiMatchBox } from "@/lib/pdf/find-pii";

type PreviewMatch = {
  box: PiiMatchBox;
  decision: "pending" | "accepted" | "rejected";
  id: string;
};

type Rect = Omit<PiiMatchBox, "pageNumber">;

export function PiiMatchPreview({
  activeId,
  document,
  matches,
  onAddManualBox,
  pageNumber,
}: {
  activeId: string | null;
  document: PDFDocumentProxy;
  matches: readonly PreviewMatch[];
  onAddManualBox: (box: PiiMatchBox) => void;
  pageNumber: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [draft, setDraft] = useState<Rect | null>(null);

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;

    async function renderPage(renderCanvas: HTMLCanvasElement) {
      const page = await document.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: boundedRenderScale(base.width, base.height, 1.15),
      });
      const context = renderCanvas.getContext("2d", { alpha: false });
      if (!context || cancelled) {
        page.cleanup();
        return;
      }
      renderCanvas.width = Math.floor(viewport.width);
      renderCanvas.height = Math.floor(viewport.height);
      context.fillStyle = "white";
      context.fillRect(0, 0, renderCanvas.width, renderCanvas.height);
      await page.render({
        canvas: renderCanvas,
        canvasContext: context,
        viewport,
      }).promise;
      page.cleanup();
    }

    void renderPage(canvas);
    return () => {
      cancelled = true;
    };
  }, [document, pageNumber]);

  function point(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(
        0,
        Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100),
      ),
      y: Math.max(
        0,
        Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100),
      ),
    };
  }

  function rectangle(
    start: { x: number; y: number },
    end: { x: number; y: number },
  ): Rect {
    return {
      height: Math.abs(end.y - start.y),
      left: Math.min(start.x, end.x),
      top: Math.min(start.y, end.y),
      width: Math.abs(end.x - start.x),
    };
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!drawing) return;
    startRef.current = point(event);
    setDraft(rectangle(startRef.current, startRef.current));
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    if (startRef.current) setDraft(rectangle(startRef.current, point(event)));
  }

  function pointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!startRef.current) return;
    const box = rectangle(startRef.current, point(event));
    startRef.current = null;
    setDraft(null);
    if (box.width > 1 && box.height > 1) {
      onAddManualBox({ ...box, pageNumber });
      setDrawing(false);
    }
  }

  return (
    <div>
      <button
        aria-pressed={drawing}
        className="mb-2 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-bold"
        onClick={() => setDrawing((current) => !current)}
        type="button"
      >
        {drawing ? "Cancel drawing" : "Draw manual redaction box"}
      </button>
      <p className="mb-2 text-xs text-zinc-600">
        {drawing
          ? "Drag across the page to mark an area."
          : "Use a box when text detection misses an area. Review the final PDF visually."}
      </p>
      <div
        aria-label="Highlighted matches on the current page"
        className={`relative overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 ${drawing ? "cursor-crosshair touch-none" : ""}`}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerCancel={() => {
          startRef.current = null;
          setDraft(null);
        }}
        onPointerUp={pointerUp}
        role={drawing ? "application" : undefined}
      >
        <canvas className="block w-full" ref={canvasRef} />
        {matches.map((match) => (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute ${match.decision === "accepted" ? "bg-black/75" : match.decision === "rejected" ? "bg-zinc-400/30" : "bg-amber-400/55"} ${activeId === match.id ? "ring-2 ring-red-600" : ""}`}
            key={match.id}
            style={{
              height: `${match.box.height}%`,
              left: `${match.box.left}%`,
              top: `${match.box.top}%`,
              width: `${match.box.width}%`,
            }}
          />
        ))}
        {draft ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute border-2 border-red-600 bg-red-500/35"
            style={{
              height: `${draft.height}%`,
              left: `${draft.left}%`,
              top: `${draft.top}%`,
              width: `${draft.width}%`,
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
