"use client";

import { useState } from "react";
import { InlinePdfViewer } from "@/components/pdf/pdf-viewer";
import { WorkspacePreview } from "@/components/tools/workspace-panels";
import { formatFileSize } from "@/lib/files/format-file-size";

export function CompressionComparison({
  original,
  compressed,
}: {
  original: File;
  compressed: File;
}) {
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const savedBytes = Math.max(0, original.size - compressed.size);
  const savedPercent = original.size ? (savedBytes / original.size) * 100 : 0;

  return (
    <WorkspacePreview>
      <section className="mt-6 space-y-4" aria-label="Compression comparison">
        <div>
          <h2 className="text-lg font-bold text-zinc-950">
            Compare compression
          </h2>
          <p className="mt-1 text-sm text-zinc-600">
            {formatFileSize(original.size)} to {formatFileSize(compressed.size)}
            {" · "}
            {savedPercent.toFixed(1)}% saved ({formatFileSize(savedBytes)}).{" "}
            Page and zoom controls stay in sync.
          </p>
        </div>
        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          {[
            { file: original, label: "Original PDF" },
            { file: compressed, label: "Compressed PDF" },
          ].map(({ file, label }) => (
            <section
              key={label}
              aria-label={label}
              className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-4"
            >
              <h3 className="mb-3 text-sm font-bold text-zinc-950">
                {label} · {formatFileSize(file.size)}
              </h3>
              <InlinePdfViewer
                file={file}
                compact
                page={page}
                zoom={zoom}
                onPageChange={setPage}
                onZoomChange={setZoom}
              />
            </section>
          ))}
        </div>
      </section>
    </WorkspacePreview>
  );
}
