"use client";
import { ChristmasDownloadCelebration } from "./christmas-download-celebration";
import "pdfjs-dist/web/pdf_viewer.css";
import { useEffect, useRef, useState } from "react";
import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  RenderTask,
} from "pdfjs-dist";
import { Button } from "@/components/ui/button";
import { getPdfJs, destroyLoadingTask } from "@/lib/pdf/pdfjs";
import { createDownload } from "@/lib/files/create-download";
import { createOutputName } from "@/lib/files/create-output-name";
import { assertOutputBudget } from "@/lib/performance/resource-limits";
import { useLocalOperation } from "@/hooks/use-local-operation";
import { WorkspaceOptions, WorkspacePreview } from "./workspace-panels";
import { LocalJobControls } from "./local-job-controls";
import { ContinueWithPdf } from "./continue-with-pdf";
import { EditorNavigationGuard } from "./editor-navigation-guard";

export function XfaFormWorkspace({ file }: { file: File }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [output, setOutput] = useState<File | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  const job = useLocalOperation(file);
  useEffect(() => {
    let active = true;
    let task: PDFDocumentLoadingTask | undefined;
    void (async () => {
      try {
        const engine = await getPdfJs();
        const data = new Uint8Array(await file.arrayBuffer());
        if (!active) return;
        task = engine.getDocument({
          data,
          enableXfa: true,
          standardFontDataUrl: "/pdf-standard-fonts/",
          useWorkerFetch: false,
        });
        const loaded = await task.promise;
        if (!active) return;
        if (!loaded.isPureXfa && !(await loaded.getFieldObjects()))
          throw new Error(
            "This XFA template cannot be displayed by the browser. Open it in an XFA-capable PDF reader; the original file is unchanged.",
          );
        setPdf(loaded);
      } catch (cause) {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "This XFA form could not be opened.",
          );
      }
    })();
    return () => {
      active = false;
      destroyLoadingTask(task);
    };
  }, [file]);
  function markEdited() {
    setUnsaved(true);
    setOutput(null);
  }

  async function save() {
    if (!pdf) return;
    setError("");
    try {
      const bytes = await job.run([file], "pdf", async ({ checkpoint }) => {
        await checkpoint();
        const bytes = await pdf.saveDocument();
        assertOutputBudget(bytes.byteLength);
        return bytes;
      });
      if (bytes) {
        setOutput(
          new File([bytes], createOutputName(file.name, { suffix: "filled" }), {
            type: "application/pdf",
          }),
        );
        setUnsaved(false);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "This XFA form could not be saved.",
      );
    }
  }
  return (
    <>
      {unsaved && <EditorNavigationGuard />}
      <WorkspaceOptions>
        <section className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4">
          <h2 className="text-lg font-semibold">Fill XFA form</h2>
          <p className="text-sm">
            Edit fields directly on the page, then download the filled PDF. XFA
            data is preserved. Review your answers: embedded scripts, automatic
            calculations, and some dynamic layouts may require an XFA-capable
            desktop reader.
          </p>
          {error && (
            <p role="alert" className="text-red-700">
              {error}
            </p>
          )}
          {!pdf && !error && <p role="status">Opening XFA form…</p>}
          {pdf && (
            <fieldset disabled={job.busy} className="space-y-3">
              <label className="block text-sm font-semibold">
                Form page
                <input
                  type="number"
                  min={1}
                  max={pdf.numPages}
                  value={page}
                  className="ml-2 w-20 rounded border p-2"
                  onChange={(event) =>
                    setPage(
                      Math.max(
                        1,
                        Math.min(pdf.numPages, Number(event.target.value) || 1),
                      ),
                    )
                  }
                />
                <span className="ml-2">of {pdf.numPages}</span>
              </label>
              <Button onClick={save}>Save filled XFA PDF</Button>
            </fieldset>
          )}
          <LocalJobControls job={job} onRetry={save} />
          {output && (
            <div>
              <ChristmasDownloadCelebration browserOnly result={output}>
                <Button
                  onClick={() =>
                    createDownload(output, { filename: output.name })
                  }
                >
                  Download filled XFA PDF
                </Button>
              </ChristmasDownloadCelebration>
              <ContinueWithPdf file={output} />
            </div>
          )}
        </section>
      </WorkspaceOptions>
      <WorkspacePreview>
        {pdf && (
          <fieldset
            disabled={job.busy}
            className="min-w-0 overflow-auto rounded border bg-zinc-100 p-3"
            onInputCapture={markEdited}
            onChangeCapture={markEdited}
            onClickCapture={(event) => {
              if ((event.target as HTMLElement).closest("a"))
                event.preventDefault();
            }}
          >
            <NativeFormPage
              document={pdf}
              pageNumber={page}
              onError={setError}
            />
          </fieldset>
        )}
      </WorkspacePreview>
    </>
  );
}

function NativeFormPage({
  document: pdf,
  pageNumber,
  onError,
}: {
  document: PDFDocumentProxy;
  pageNumber: number;
  onError: (message: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = host.current!;
    let active = true;
    let rendering: RenderTask | undefined;
    container.replaceChildren();
    void (async () => {
      try {
        const engine = await getPdfJs();
        const { SimpleLinkService, EventBus } =
          await import("pdfjs-dist/web/pdf_viewer.mjs");
        const linkService = new SimpleLinkService({ eventBus: new EventBus() });
        linkService.externalLinkEnabled = false;
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1 });
        if (!active) return;
        container.style.width = viewport.width + "px";
        container.style.height = viewport.height + "px";
        container.style.setProperty("--scale-factor", "1");
        container.style.setProperty("--total-scale-factor", "1");
        const layer = window.document.createElement("div");
        const xfa = await page.getXfa();
        if (!active) return;
        if (xfa) {
          container.append(layer);
          engine.XfaLayer.render({
            viewport: viewport.clone({ dontFlip: true }),
            div: layer,
            xfaHtml: xfa,
            annotationStorage: pdf.annotationStorage,
            linkService,
          });
        } else {
          const canvas = window.document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          container.append(canvas, layer);
          layer.className = "annotationLayer";
          rendering = page.render({
            canvas,
            viewport,
            annotationMode: engine.AnnotationMode.ENABLE_FORMS,
          });
          await rendering.promise;
          if (!active) return;
          const annotations = await page.getAnnotations();
          const objects = await pdf.getFieldObjects();
          const fieldObjects: Map<string, object[]> | null =
            objects instanceof Map
              ? objects
              : objects
                ? new Map(
                    Object.entries(objects).filter(
                      (entry): entry is [string, object[]] =>
                        Array.isArray(entry[1]),
                    ),
                  )
                : null;
          if (!active) return;
          const annotationLayer = new engine.AnnotationLayer({
            div: layer,
            page,
            viewport: viewport.clone({ dontFlip: true }),
            accessibilityManager: null,
            annotationCanvasMap: null,
            annotationEditorUIManager: null,
            structTreeLayer: null,
            commentManager: null,
            linkService,
            annotationStorage: pdf.annotationStorage,
          });
          await annotationLayer.render({
            viewport: viewport.clone({ dontFlip: true }),
            div: layer,
            page,
            annotations: annotations.filter(
              (annotation) => annotation.subtype === "Widget",
            ),
            linkService,
            annotationStorage: pdf.annotationStorage,
            renderForms: true,
            enableScripting: false,
            hasJSActions: false,
            fieldObjects,
          });
        }
        // Supply accessible names for templates without their own labels.
        container
          .querySelectorAll<
            HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
          >("input,textarea,select")
          .forEach((element, index) => {
            if (!element.getAttribute("aria-label") && !element.labels?.length)
              element.setAttribute(
                "aria-label",
                element.getAttribute("name") || "XFA field " + (index + 1),
              );
          });
      } catch (cause) {
        if (active)
          onError(
            cause instanceof Error
              ? cause.message
              : "This form page could not be rendered.",
          );
      }
    })();
    return () => {
      active = false;
      rendering?.cancel();
      container.replaceChildren();
    };
  }, [pdf, pageNumber, onError]);
  return (
    <div
      ref={host}
      aria-label={"Interactive form page " + pageNumber}
      className="relative bg-white"
    />
  );
}
