"use client";
import { ChristmasDownloadCelebration } from "./christmas-download-celebration";
import { useCallback, useMemo, useState } from "react";
import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { PdfViewer } from "@/components/pdf/pdf-viewer";
import { PrivacyNotice } from "@/components/pdf/privacy-notice";
import { Button } from "@/components/ui/button";
import { usePdfWorkerProcessor } from "@/hooks/use-pdf-worker-processor";
import { createDownload } from "@/lib/files/create-download";
import {
  formatBatesLabel,
  validateBatesSettings,
} from "@/lib/pdf/bates-numbering";
import { ProcessingCard } from "./processing-card";
import { WorkspaceOptions } from "./workspace-panels";

const field =
  "mt-1 block min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base";
export function DocumentPacketWorkspace() {
  const [files, setFiles] = useState<LocalUploadedFile[]>([]);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [title, setTitle] = useState("Document packet");
  const [subtitle, setSubtitle] = useState("");
  const [prefix, setPrefix] = useState("CASE-");
  const [startNumber, setStartNumber] = useState(1);
  const [padWidth, setPadWidth] = useState(4);
  const { state, start, reset, cancel, retry } = usePdfWorkerProcessor();
  const busy = state.status === "processing";
  const changeFiles = useCallback(
    (next: LocalUploadedFile[]) => {
      reset();
      setFiles(next);
      setTitles((current) =>
        Object.fromEntries(
          next.map((entry) => [
            entry.id,
            current[entry.id] ?? entry.file.name.replace(/\.pdf$/i, ""),
          ]),
        ),
      );
    },
    [reset],
  );
  let settingsError = "";
  try {
    validateBatesSettings({ prefix, startNumber, padWidth });
    if (!title.trim()) settingsError = "Enter a cover title.";
    if (files.some((file) => !titles[file.id]?.trim()))
      settingsError = "Enter a title for each document.";
  } catch (error) {
    settingsError = (error as Error).message;
  }
  const output = useMemo(
    () =>
      state.result?.outputBytes
        ? new File([state.result.outputBytes], "document-packet.pdf", {
            type: "application/pdf",
          })
        : null,
    [state.result],
  );
  function build() {
    if (settingsError || busy) return;
    void start(files, "document-packet", {
      packet: {
        title,
        subtitle,
        prefix,
        startNumber,
        padWidth,
        sections: files.map((file) => ({
          id: file.id,
          title: titles[file.id],
        })),
      },
    });
  }
  return (
    <div>
      <FileUploader
        acceptedTypes={["pdf"]}
        handoffTool="document-packet"
        multiple
        allowReorder
        onFilesChange={changeFiles}
      />
      {files.length > 0 && (
        <WorkspaceOptions>
          <fieldset
            disabled={busy}
            className="my-5 space-y-4 rounded-xl border border-zinc-200 bg-white p-4"
            onChange={() => reset()}
          >
            <h2 className="text-lg font-bold">Packet settings</h2>
            <label className="block text-sm font-semibold">
              Cover title
              <input
                className={field}
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className="block text-sm font-semibold">
              Cover subtitle (optional)
              <textarea
                className={field + " min-h-24 py-2"}
                maxLength={500}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
              />
            </label>
            <p className="text-sm text-zinc-600">
              Use the file arrows above to set the document order. Section
              titles appear in the contents and bookmarks.
            </p>
            {files.map((file, index) => (
              <label key={file.id} className="block text-sm font-semibold">
                Section {index + 1} title
                <input
                  className={field}
                  maxLength={160}
                  value={titles[file.id] ?? ""}
                  onChange={(e) =>
                    setTitles((current) => ({
                      ...current,
                      [file.id]: e.target.value,
                    }))
                  }
                />
              </label>
            ))}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-semibold">
                Bates prefix
                <input
                  className={field}
                  maxLength={24}
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                />
              </label>
              <label className="block text-sm font-semibold">
                Starting number
                <input
                  className={field}
                  type="number"
                  min={1}
                  value={startNumber || ""}
                  onChange={(e) => setStartNumber(Number(e.target.value))}
                />
              </label>
              <label className="block text-sm font-semibold">
                Minimum digits
                <input
                  className={field}
                  type="number"
                  min={1}
                  max={12}
                  value={padWidth || ""}
                  onChange={(e) => setPadWidth(Number(e.target.value))}
                />
              </label>
            </div>
            <p className="text-sm text-zinc-600">
              The cover and contents are included in the Bates sequence
              {!settingsError
                ? ", starting with " +
                  formatBatesLabel({ prefix, startNumber, padWidth }, 0)
                : ""}
              . Filled form fields become static page content.
            </p>
            {settingsError && (
              <p role="alert" className="text-sm text-red-700">
                {settingsError}
              </p>
            )}
            <Button type="button" disabled={!!settingsError} onClick={build}>
              Build packet
            </Button>
          </fieldset>
        </WorkspaceOptions>
      )}
      {state.status !== "idle" && state.status !== "success" && (
        <ProcessingCard
          state={state}
          onCancel={cancel}
          onRetry={retry}
          onReset={reset}
        />
      )}
      {output && (
        <section className="my-5 rounded-xl border border-zinc-200 p-4">
          <h2 className="font-bold">Your packet is ready</h2>
          <p className="my-3 text-sm">
            {state.result?.totalPages} pages with a cover, clickable contents,
            section bookmarks, and continuous Bates numbers.
          </p>
          <ChristmasDownloadCelebration browserOnly result={output}>
            <Button
              type="button"
              onClick={() => createDownload(output, { filename: output.name })}
            >
              Download packet
            </Button>
          </ChristmasDownloadCelebration>
        </section>
      )}
      {output && <PdfViewer file={output} />}
      <PrivacyNotice />
    </div>
  );
}
