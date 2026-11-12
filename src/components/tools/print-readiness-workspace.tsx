"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { PdfPageCanvas } from "@/components/pdf/pdf-page-canvas";
import { PrivacyNotice } from "@/components/pdf/privacy-notice";
import { Button } from "@/components/ui/button";
import { useLocalOperation } from "@/hooks/use-local-operation";
import { getPdfJs, destroyLoadingTask } from "@/lib/pdf/pdfjs";
import {
  inspectPrintPages,
  paperSize,
  type PrintPage,
} from "@/lib/pdf/print-readiness";
import { LocalJobControls } from "./local-job-controls";
import { WorkspaceOptions, WorkspacePreview } from "./workspace-panels";

export function PrintReadinessWorkspace() {
  const [files, setFiles] = useState<LocalUploadedFile[]>([]);
  return (
    <>
      <FileUploader acceptedTypes={["pdf"]} onFilesChange={setFiles} />
      {files[0] && <Review key={files[0].id} file={files[0].file} />}
      <PrivacyNotice />
    </>
  );
}

function Review({ file }: { file: File }) {
  const job = useLocalOperation(file);
  const task = useRef<PDFDocumentLoadingTask | null>(null);
  const [report, setReport] = useState<{
    pdf: PDFDocumentProxy;
    pages: PrintPage[];
  } | null>(null);
  const [number, setNumber] = useState(1);
  useEffect(() => () => destroyLoadingTask(task.current), []);
  async function check() {
    try {
      const result = await job.run(
        [file],
        "render",
        async ({ signal, report: progress }) => {
          const api = await getPdfJs();
          const data = await file.arrayBuffer();
          signal.throwIfAborted();
          const loading = api.getDocument({ data, useWorkerFetch: false });
          task.current = loading;
          const release = () => {
            if (task.current === loading) {
              task.current = null;
              destroyLoadingTask(loading);
            }
          };
          signal.addEventListener("abort", release, { once: true });
          try {
            const pdf = await loading.promise;
            const pages = await inspectPrintPages(pdf, api, signal, (done) =>
              progress(
                done,
                pdf.numPages,
                "Checking page " + done + " of " + pdf.numPages,
              ),
            );
            signal.throwIfAborted();
            return { pdf, pages };
          } catch (error) {
            release();
            throw error;
          } finally {
            signal.removeEventListener("abort", release);
          }
        },
      );
      if (result) {
        setNumber(result.pages.find((p) => p.findings.length)?.number ?? 1);
        setReport(result);
      }
    } catch {
      /* LocalJobControls displays the job error and retry action. */
    }
  }
  const selected = report?.pages[number - 1];
  const flagged = report?.pages.filter((p) => p.findings.length).length ?? 0;
  return (
    <>
      <WorkspaceOptions>
        <LocalJobControls job={job} onRetry={check} />
        {!report &&
          !job.busy &&
          !["error", "cancelled"].includes(job.state.phase) && (
            <Button type="button" onClick={check}>
              Check print readiness
            </Button>
          )}
        {report && selected && (
          <section className="my-4 space-y-4 rounded-xl border border-zinc-200 bg-white p-4">
            <h2 className="text-lg font-bold">Print review</h2>
            <p role="status">
              {flagged} of {report.pages.length} pages flagged for review.
            </p>
            <label className="block text-sm font-semibold">
              Review page
              <select
                className="mt-2 block min-h-11 w-full rounded-lg border bg-white px-3"
                value={number}
                onChange={(e) => setNumber(Number(e.target.value))}
              >
                {report.pages.map((p) => (
                  <option key={p.number} value={p.number}>
                    Page {p.number} ·{" "}
                    {p.findings.length ? "Review" : "No flags"}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-sm">
              {selected.width
                ? paperSize(selected.width, selected.height) +
                  " · " +
                  selected.rotation +
                  "° rotation"
                : "Page dimensions unavailable"}
            </p>
            {selected.findings.length ? (
              <ul className="list-disc space-y-2 pl-5 text-sm">
                {selected.findings.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm">No issues found by these checks.</p>
            )}
            <p className="text-xs leading-5 text-zinc-600">
              Sizes and rotations are compared with the most common values.
              Image checks flag large images below 150 PPI at actual size.
              Printer settings can change the result.
            </p>
          </section>
        )}
      </WorkspaceOptions>
      {report && (
        <WorkspacePreview>
          <section aria-label="Print page preview" className="mt-4 min-w-0">
            <h2 className="mb-3 font-bold">Page {number} preview</h2>
            <PdfPageCanvas document={report.pdf} pageNumber={number} zoom={1} />
          </section>
        </WorkspacePreview>
      )}
    </>
  );
}
