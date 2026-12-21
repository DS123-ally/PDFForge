"use client";
import { ChristmasDownloadCelebration } from "./christmas-download-celebration";

import { useEffect, useState } from "react";
import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { PrivacyNotice } from "@/components/pdf/privacy-notice";
import { Button } from "@/components/ui/button";
import { WorkspaceOptions } from "./workspace-panels";
import { useLocalOperation } from "@/hooks/use-local-operation";
import { createDownload } from "@/lib/files/create-download";
import {
  moveBookmark,
  readBookmarks,
  subtreeEnd,
  writeBookmarks,
  type Bookmark,
  type Move,
} from "@/lib/pdf/bookmarks";

export function BookmarkWorkspace() {
  const [files, setFiles] = useState<LocalUploadedFile[]>([]);
  return (
    <>
      <FileUploader acceptedTypes={["pdf"]} onFilesChange={setFiles} />
      {files[0] && <Editor key={files[0].id} file={files[0].file} />}
      <PrivacyNotice />
    </>
  );
}

const field =
  "mt-1 block min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base";
const moves: [Move, string][] = [
  ["up", "Move up"],
  ["down", "Move down"],
  ["indent", "Nest under previous"],
  ["outdent", "Move out one level"],
];

function Editor({ file }: { file: File }) {
  const [rows, setRows] = useState<Bookmark[]>([]);
  const [pageCount, setPageCount] = useState(0);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const job = useLocalOperation(file);
  const [downloadResult, setDownloadResult] = useState<Uint8Array | null>(null);
  useEffect(() => {
    let active = true;
    readBookmarks(file)
      .then((result) => {
        if (!active) return;
        setRows(result.rows);
        setSelected(result.rows[0]?.id ?? "");
        setPageCount(result.pageCount);
      })
      .catch(() => {
        if (active)
          setError("The bookmark outline could not be read from this PDF.");
      });
    return () => {
      active = false;
    };
  }, [file]);
  const index = rows.findIndex((row) => row.id === selected);
  const current = rows[index];
  function update(values: Partial<Pick<Bookmark, "page" | "title">>) {
    setRows(
      rows.map((row) => (row.id === selected ? { ...row, ...values } : row)),
    );
  }
  function add() {
    const id = crypto.randomUUID();
    const at = current ? subtreeEnd(rows, index) : rows.length;
    setRows([
      ...rows.slice(0, at),
      {
        id,
        depth: current?.depth ?? 0,
        title: "New bookmark",
        page: current?.page ?? 1,
      },
      ...rows.slice(at),
    ]);
    setSelected(id);
  }
  async function download() {
    try {
      setError("");
      setDownloadResult(null);
      const bytes = await job.run([file], "pdf", () =>
        writeBookmarks(file, rows),
      );
      if (bytes) {
        createDownload(bytes, { sourceName: file.name, suffix: "bookmarked" });
        setDownloadResult(bytes);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "The PDF could not be saved.");
    }
  }

  return (
    <WorkspaceOptions>
      <section className="my-5 space-y-4 rounded-xl border border-zinc-200 bg-white p-4">
        <h2 className="text-lg font-bold">Bookmarks</h2>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        {!pageCount && !error && <p role="status">Reading bookmarks…</p>}
        {pageCount > 0 && (
          <fieldset disabled={job.busy} className="min-w-0 space-y-4">
            {rows.length > 0 ? (
              <label className="block text-sm font-semibold">
                Document outline
                <select
                  className={field}
                  size={Math.min(12, Math.max(3, rows.length))}
                  value={selected}
                  onChange={(e) => setSelected(e.target.value)}
                >
                  {rows.map((row) => (
                    <option key={row.id} value={row.id}>
                      {"　".repeat(Math.min(20, row.depth))}
                      {row.depth ? "↳ " : ""}
                      {row.title || "(untitled)"}
                      {row.page ? " · p. " + row.page : ""}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="text-sm">This PDF has no bookmarks yet.</p>
            )}
            <Button type="button" variant="secondary" onClick={add}>
              Add bookmark
            </Button>
            {current && (
              <>
                <label className="block text-sm font-semibold">
                  Bookmark title
                  <input
                    className={field}
                    value={current.title}
                    onChange={(e) => update({ title: e.target.value })}
                  />
                </label>
                <label className="block text-sm font-semibold">
                  Destination page (1–{pageCount})
                  <input
                    className={field}
                    type="number"
                    min={1}
                    max={pageCount}
                    placeholder={
                      current.page === null
                        ? "Keep existing destination"
                        : "Page number"
                    }
                    value={current.page || ""}
                    onChange={(e) => update({ page: Number(e.target.value) })}
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  {moves.map(([move, label]) => {
                    const moved = moveBookmark(rows, index, move);
                    return (
                      <Button
                        key={move}
                        type="button"
                        variant="secondary"
                        disabled={moved === rows}
                        onClick={() => setRows(moved)}
                      >
                        {label}
                      </Button>
                    );
                  })}
                </div>
              </>
            )}
            <ChristmasDownloadCelebration browserOnly result={downloadResult}>
              <Button
                type="button"
                onClick={download}
                disabled={
                  !rows.length ||
                  rows.some(
                    (row) =>
                      !row.title.trim() ||
                      (row.page !== null &&
                        (!Number.isInteger(row.page) ||
                          row.page < 1 ||
                          row.page > pageCount)),
                  )
                }
              >
                Download bookmarked PDF
              </Button>
            </ChristmasDownloadCelebration>
          </fieldset>
        )}
        {job.busy && <p role="status">Saving bookmarks…</p>}
      </section>
    </WorkspaceOptions>
  );
}
