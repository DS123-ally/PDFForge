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
import {
  inspectAccessibility,
  type Finding,
} from "@/lib/pdf/accessibility-check";
import { getPdfJs, destroyLoadingTask } from "@/lib/pdf/pdfjs";
import { createDownload } from "@/lib/files/create-download";
import { LocalJobControls } from "./local-job-controls";
import { WorkspaceOptions, WorkspacePreview } from "./workspace-panels";

export function AccessibilityCheckWorkspace() {
  const [files, setFiles] = useState<LocalUploadedFile[]>([]);
  return (
    <>
      <FileUploader
        acceptedTypes={["pdf"]}
        handoffTool="pdf-accessibility-checker"
        onFilesChange={setFiles}
      />
      {files[0] && <Review key={files[0].id} file={files[0].file} />}
      <PrivacyNotice />
    </>
  );
}

const statusLabels = {
  present: "Found",
  issue: "Issue",
  review: "Manual review",
  unknown: "Unchecked",
};

function Findings({ findings }: { findings: Finding[] }) {
  return (
    <ul className="space-y-3">
      {findings.map(({ status, label, detail }) => (
        <li key={label} className="rounded-lg border border-zinc-200 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">{label}</h3>
            <span
              className={`rounded-full px-2 py-1 text-xs font-semibold ${status === "issue" ? "bg-red-100 text-red-800" : status === "present" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}
            >
              {statusLabels[status]}
            </span>
          </div>
          <p className="mt-1 text-sm leading-6 text-zinc-700">{detail}</p>
        </li>
      ))}
    </ul>
  );
}

function Review({ file }: { file: File }) {
  const job = useLocalOperation(file);
  const task = useRef<PDFDocumentLoadingTask | null>(null);
  const [report, setReport] = useState<{
    pdf: PDFDocumentProxy;
    results: Awaited<ReturnType<typeof inspectAccessibility>>;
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
          const loading = api.getDocument({
            data,
            disableAutoFetch: true,
            disableStream: true,
            useWorkerFetch: false,
          });
          task.current = loading;
          function release() {
            if (task.current === loading) {
              task.current = null;
              destroyLoadingTask(loading);
            }
          }
          signal.addEventListener("abort", release, { once: true });
          try {
            const pdf = await loading.promise;
            const results = await inspectAccessibility(pdf, signal, (done) =>
              progress(
                done,
                pdf.numPages,
                `Checking page ${done} of ${pdf.numPages}`,
              ),
            );
            signal.throwIfAborted();
            return { pdf, results };
          } catch (error) {
            release();
            throw error;
          } finally {
            signal.removeEventListener("abort", release);
          }
        },
      );
      if (result) {
        setReport(result);
        setNumber(
          result.results.pages.find((page) =>
            page.findings.some((item) => item.status === "issue"),
          )?.number ?? 1,
        );
      }
    } catch {
      // The local job controls display errors and offer retry.
    }
  }
  const selected = report?.results.pages[number - 1];
  const issueCount = report
    ? [
        ...report.results.document,
        ...report.results.pages.flatMap((page) => page.findings),
      ].filter((item) => item.status === "issue").length
    : 0;
  return (
    <>
      <WorkspaceOptions>
        <LocalJobControls job={job} onRetry={check} />
        {!report &&
          !job.busy &&
          !["error", "cancelled"].includes(job.state.phase) && (
            <Button type="button" onClick={check}>
              Check accessibility
            </Button>
          )}
        {report && selected && (
          <section className="my-4 min-w-0 space-y-4 rounded-xl border border-zinc-200 bg-white p-4">
            <h2 className="text-lg font-bold">Accessibility review</h2>
            <p role="status">
              {issueCount} detected {issueCount === 1 ? "issue" : "issues"}{" "}
              across document and page checks.
            </p>
            <p className="text-sm text-zinc-600">
              This is a preliminary review. Semantic accuracy, reading order,
              contrast, keyboard navigation and WCAG/PDF/UA conformance require
              further review.
            </p>
            <h3 className="font-semibold">Document checks</h3>
            <Findings findings={report.results.document} />
            <label className="block text-sm font-semibold">
              Review page
              <select
                className="mt-2 block min-h-11 w-full rounded-lg border bg-white px-3"
                value={number}
                onChange={(event) => setNumber(Number(event.target.value))}
              >
                {report.results.pages.map((page) => (
                  <option key={page.number} value={page.number}>
                    Page {page.number} ·{" "}
                    {page.findings.some((item) => item.status === "issue")
                      ? "Issues"
                      : "Review"}
                  </option>
                ))}
              </select>
            </label>
            <Findings findings={selected.findings} />
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                const results = {
                  document: report.results.document,
                  pages: report.results.pages.map(({ number, findings }) => ({
                    number,
                    findings,
                  })),
                  scope:
                    "Preliminary accessibility review; manual checks required.",
                };
                createDownload(
                  new Blob([JSON.stringify(results, null, 2)], {
                    type: "application/json",
                  }),
                  { filename: "accessibility-review.json" },
                );
              }}
            >
              Download review (JSON)
            </Button>
          </section>
        )}
      </WorkspaceOptions>
      {report && selected && (
        <WorkspacePreview>
          <section
            className="mt-4 min-w-0 space-y-4"
            aria-label="Accessibility page preview"
          >
            <h2 className="font-bold">Page {number} preview</h2>
            <PdfPageCanvas document={report.pdf} pageNumber={number} zoom={1} />
            <h3 className="font-semibold">Tag order preview</h3>
            <p className="text-sm text-zinc-600">
              Up to 80 structure labels and matching text excerpts in tag order.
              Compare with the page and verify using a screen reader.
            </p>
            {selected.readingOrder.length ? (
              <ol className="max-h-80 list-decimal overflow-auto rounded-lg border p-4 pl-9 text-sm leading-6 break-words">
                {selected.readingOrder.map((entry, index) => (
                  <li key={index}>{entry}</li>
                ))}
              </ol>
            ) : (
              <p className="text-sm">
                No tag order preview available for this page.
              </p>
            )}
          </section>
        </WorkspacePreview>
      )}
    </>
  );
}
