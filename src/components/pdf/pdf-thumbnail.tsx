"use client";

import { FileImage, FileText, Lock } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import { renderPdfFileThumbnail } from "@/lib/pdf/file-thumbnail";
import { registerTemporaryCleanup } from "@/lib/privacy/temporary-data";

type PdfThumbnailProps = {
  label?: string;
  className?: string;
  file?: File;
  isPasswordProtected?: boolean;
};

export function PdfThumbnail({
  file,
  isPasswordProtected = false,
  label = file?.name ?? "PDF",
  className,
}: PdfThumbnailProps) {
  const itemRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const [result, setResult] = useState<{
    file: File;
    status: "ready" | "error";
  } | null>(null);
  const isPdf = Boolean(
    file && (file.type === "application/pdf" || /\.pdf$/i.test(file.name)),
  );
  const isImage = Boolean(
    file &&
    (file.type.startsWith("image/") || /\.(png|jpe?g)$/i.test(file.name)),
  );
  const canPreview = isPdf && !isPasswordProtected;
  const status = isPasswordProtected
    ? "locked"
    : !canPreview
      ? "file"
      : result && result.file === file
        ? result.status
        : "loading";

  useEffect(() => {
    const item = itemRef.current;
    if (!canPreview || !item) return;
    if (!("IntersectionObserver" in window)) {
      const timer = globalThis.setTimeout(() => setVisible(true), 0);
      return () => globalThis.clearTimeout(timer);
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "160px" },
    );
    observer.observe(item);
    return () => observer.disconnect();
  }, [canPreview]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!visible || !canPreview || !file || !canvas) return;
    const controller = new AbortController();
    const stop = () => {
      controller.abort();
      canvas.width = 0;
      canvas.height = 0;
    };
    const unregister = registerTemporaryCleanup(stop);
    void renderPdfFileThumbnail(file, canvas, controller.signal).then(
      () => {
        if (!controller.signal.aborted) setResult({ file, status: "ready" });
      },
      () => {
        if (!controller.signal.aborted) setResult({ file, status: "error" });
      },
    );
    return () => {
      unregister();
      stop();
    };
  }, [file, visible, canPreview]);

  return (
    <span
      aria-label={
        status === "ready"
          ? `First page of ${label}`
          : status === "locked"
            ? `Password-protected document: ${label}`
            : status === "error"
              ? `Preview unavailable for ${label}`
              : `${label} document thumbnail`
      }
      className={cn(
        "grid size-full shrink-0 place-items-center rounded-lg bg-zinc-100 p-1.5 text-zinc-500",
        className,
      )}
      data-preview-state={status}
      ref={itemRef}
      role="img"
      title={
        status === "error"
          ? "First-page preview unavailable. You can still use this file."
          : status === "locked"
            ? "Preview is unavailable for password-protected PDFs."
            : "First-page preview"
      }
    >
      {canPreview ? (
        <canvas
          aria-hidden="true"
          className={cn(
            "max-h-full max-w-full bg-white shadow-2xs",
            status !== "ready" && "hidden",
          )}
          ref={canvasRef}
        />
      ) : null}
      {status !== "ready" ? (
        isPasswordProtected ? (
          <Lock aria-hidden="true" className="size-5 text-amber-600" />
        ) : isImage ? (
          <FileImage aria-hidden="true" className="size-6" />
        ) : (
          <FileText
            aria-hidden="true"
            className={cn(
              "size-6",
              status === "loading" &&
                "animate-pulse motion-reduce:animate-none",
            )}
          />
        )
      ) : null}
    </span>
  );
}
