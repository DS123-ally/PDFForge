"use client";

import { ChevronDown, FilePlus2, ShieldCheck, UploadCloud } from "lucide-react";
import {
  type DragEvent,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { Button } from "@/components/ui/button";
import { FileListItem } from "@/components/pdf/file-list-item";
import { formatFileSize } from "@/lib/files/format-file-size";
import { ObjectUrlManager } from "@/lib/files/object-url-manager";
import { registerTemporaryCleanup } from "@/lib/privacy/temporary-data";
import { takeToolFiles } from "@/lib/files/tool-file-handoff";
import {
  type AcceptedFileType,
  createFileFingerprint,
  defaultMaxFileSizeBytes,
  getAcceptAttribute,
  validateFiles,
} from "@/lib/files/validate-file";
import { getMemoryWarningMessage } from "@/lib/performance/memory";
import { cn } from "@/lib/utils";
import { assessWorkload } from "@/lib/performance/preflight";
import { isJobCancelled } from "@/lib/performance/job-queue";

type FileUploaderProps = {
  acceptedTypes?: readonly AcceptedFileType[];
  allowDirectorySelection?: boolean;
  allowPasswordProtected?: boolean;
  allowReorder?: boolean;
  clearSignal?: number;
  maxFileSizeBytes?: number;
  multiple?: boolean;
  handoffTool?: string;
  onFilesChange?: (files: LocalUploadedFile[]) => void;
  onReady?: (files: LocalUploadedFile[]) => void;
  renderReadyContent?: (
    files: LocalUploadedFile[],
    rejectedCount: number,
  ) => ReactNode;
  tone?: "default" | "soft";
};

export type LocalUploadedFile = {
  file: File;
  fingerprint: string;
  id: string;
  isPasswordProtected?: boolean;
  pageCount?: number;
  previewUrl: string;
  relativePath?: string;
};

type RejectedFile = {
  id: string;
  name: string;
  message: string;
};

type LocalDirectoryHandle = {
  kind: "directory";
  name: string;
  values(): AsyncIterable<LocalDirectoryHandle | FileSystemFileHandle>;
};

export function FileUploader({
  acceptedTypes = ["pdf"],
  allowDirectorySelection,
  allowPasswordProtected = false,
  allowReorder = false,
  clearSignal = 0,
  maxFileSizeBytes = defaultMaxFileSizeBytes,
  multiple = false,
  handoffTool,
  onFilesChange,
  onReady,
  renderReadyContent,
  tone = "default",
}: FileUploaderProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const objectUrls = useRef<ObjectUrlManager | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [draggedFileId, setDraggedFileId] = useState<string | null>(null);
  const [files, setFiles] = useState<LocalUploadedFile[]>([]);
  const [rejectedFiles, setRejectedFiles] = useState<RejectedFile[]>([]);
  const [isChecking, setIsChecking] = useState(false);
  const [checkMessage, setCheckMessage] = useState("");
  const validationRef = useRef<AbortController | null>(null);
  const validationId = useRef(0);
  const folderRequest = useRef<symbol | null>(null);
  const supportsDirectoryPicker = useSyncExternalStore(
    subscribeToDirectoryPickerAvailability,
    () =>
      ("showDirectoryPicker" in window &&
        typeof window.showDirectoryPicker === "function") ||
      "webkitdirectory" in HTMLInputElement.prototype,
    () => false,
  );

  const accept = useMemo(
    () => getAcceptAttribute(acceptedTypes),
    [acceptedTypes],
  );
  const selectedFingerprints = useMemo(
    () => new Set(files.map((file) => file.fingerprint)),
    [files],
  );
  const selectedCount = files.length;
  const pageCountSummary = getPageCountSummary(files);
  const pdfOnly = acceptedTypes.length === 1 && acceptedTypes[0] === "pdf";
  const preflight = useMemo(
    () => assessWorkload(files.map((entry) => entry.file)),
    [files],
  );
  const memoryWarning = useMemo(
    () =>
      getMemoryWarningMessage(
        files.reduce((total, file) => total + file.file.size, 0),
      ),
    [files],
  );

  useEffect(() => {
    objectUrls.current = new ObjectUrlManager();
    const input = inputRef.current;
    const resetFolderMode = () => input?.removeAttribute("webkitdirectory");
    input?.addEventListener("cancel", resetFolderMode);
    const unregister = registerTemporaryCleanup(() => {
      validationRef.current?.abort();
      objectUrls.current?.revokeAll();
    });

    return () => {
      unregister();
      input?.removeEventListener("cancel", resetFolderMode);
      folderRequest.current = null;
      validationRef.current?.abort();
      objectUrls.current?.revokeAll();
    };
  }, []);

  useEffect(() => {
    onFilesChange?.(files);
  }, [files, onFilesChange]);

  useEffect(() => {
    if (files.length && !isChecking && !rejectedFiles.length) onReady?.(files);
  }, [files, isChecking, rejectedFiles, onReady]);

  const importHandoff = useEffectEvent(() => {
    if (!handoffTool) return;
    const incoming = takeToolFiles(handoffTool);
    if (incoming) void addFiles(incoming);
  });

  useEffect(() => {
    if (!handoffTool) return;
    // Defer the one-shot claim until Strict Mode's effect replay has finished.
    const timer = window.setTimeout(() => importHandoff(), 0);
    return () => window.clearTimeout(timer);
  }, [handoffTool]);

  useEffect(() => {
    if (clearSignal > 0) {
      clearFiles();
    }
  }, [clearSignal]);

  async function addFiles(
    fileList: FileList | File[],
    relativePaths: ReadonlyMap<File, string> = new Map(),
  ) {
    const incomingFiles = Array.from(fileList);

    if (incomingFiles.length === 0) {
      return;
    }

    setIsChecking(true);
    folderRequest.current = null;
    validationRef.current?.abort();
    const controller = new AbortController();
    validationRef.current = controller;
    const checkId = ++validationId.current;
    setCheckMessage("Checking files locally");
    try {
      if (!multiple && incomingFiles.length > 1) {
        throw new Error(
          "This tool accepts one file at a time. Choose a single file to continue.",
        );
      }
      if (incomingFiles.length + (multiple ? files.length : 0) > 200)
        throw new Error("Select at most 200 files per batch.");
      const validation = await validateFiles(
        multiple ? incomingFiles : incomingFiles.slice(0, 1),
        {
          acceptedTypes,
          allowPasswordProtected,
          existingFingerprints: selectedFingerprints,
          fingerprintForFile: (file) => {
            const relativePath = relativePaths.get(file);
            return relativePath
              ? `${relativePath}::${file.size}::${file.lastModified}`
              : createFileFingerprint(file);
          },
          maxFileSizeBytes,
          signal: controller.signal,
          onWaiting: () => {
            if (checkId === validationId.current)
              setCheckMessage(
                "Waiting for another local job before checking files",
              );
          },
          onProgress: (completed, total, message) => {
            if (checkId === validationId.current)
              setCheckMessage(`${message}: ${completed + 1} of ${total}`);
          },
        },
      );
      if (controller.signal.aborted || checkId !== validationId.current) return;

      const manager = objectUrls.current;
      const acceptedFiles = validation.valid.map(
        ({ file, fingerprint, isPasswordProtected, pageCount }) => ({
          file,
          fingerprint,
          id: createLocalFileId(file),
          isPasswordProtected,
          pageCount,
          previewUrl: manager?.create(file) ?? "",
          relativePath: relativePaths.get(file),
        }),
      );

      setFiles((currentFiles) => {
        if (multiple) {
          return [...currentFiles, ...acceptedFiles];
        }

        if (acceptedFiles.length === 0) {
          return currentFiles;
        }

        for (const file of currentFiles) {
          objectUrls.current?.revoke(file.previewUrl);
        }

        return acceptedFiles;
      });
      setRejectedFiles(
        validation.errors.map(({ file, error }, index) => ({
          id: `${createFileFingerprint(file)}::${error.code}::${index}`,
          name: file.name || "Unnamed file",
          message: error.userMessage,
        })),
      );
      setCheckMessage("");
    } catch (error) {
      if (checkId !== validationId.current) return;
      if (isJobCancelled(error))
        setCheckMessage("File checks cancelled. Select files to try again.");
      else
        setRejectedFiles([
          {
            id: "selection-error",
            name: "Selection",
            message:
              error instanceof Error
                ? error.message
                : "These files could not be checked.",
          },
        ]);
    } finally {
      if (checkId === validationId.current) {
        setIsChecking(false);
        validationRef.current = null;
        if (inputRef.current) inputRef.current.value = "";
      }
    }
  }

  function browse(folder = false) {
    const input = inputRef.current;
    if (!input) return;
    input.toggleAttribute("webkitdirectory", folder);
    input.click();
  }

  async function chooseDirectory() {
    const request = Symbol();
    folderRequest.current = request;
    const picker = (
      window as unknown as {
        showDirectoryPicker?: (options: {
          mode: "read";
        }) => Promise<LocalDirectoryHandle>;
      }
    ).showDirectoryPicker;
    if (!picker) {
      browse(true);
      return;
    }

    try {
      const directory = await picker.call(window, { mode: "read" });
      const relativePaths = new Map<File, string>();

      async function collect(handle: LocalDirectoryHandle, path: string) {
        for await (const child of handle.values()) {
          if (request !== folderRequest.current) return;
          if (child.kind === "directory") {
            await collect(child, `${path}${child.name}/`);
          } else if (child.name.toLowerCase().endsWith(".pdf")) {
            const file = await child.getFile();
            relativePaths.set(file, `${path}${child.name}`);
          }
          if (relativePaths.size + files.length > 200) return;
        }
      }

      await collect(directory, "");
      if (request === folderRequest.current)
        await addDirectoryFiles(relativePaths);
    } catch (error) {
      if (request !== folderRequest.current) return;
      if (error instanceof DOMException && error.name === "AbortError") return;
      setRejectedFiles([
        {
          id: "folder-error",
          name: "Folder",
          message: "The folder could not be read. Select PDF files instead.",
        },
      ]);
    }
  }

  async function addDirectoryFiles(paths: Map<File, string>) {
    if (!paths.size) {
      setRejectedFiles([
        {
          id: "empty-folder",
          name: "Folder",
          message: "No PDF files were found in this folder.",
        },
      ]);
      return;
    }
    const sorted = [...paths].sort(([, a], [, b]) =>
      a.localeCompare(b, undefined, { numeric: true }),
    );
    await addFiles(
      sorted.map(([file]) => file),
      paths,
    );
  }

  function removeFile(fileId: string) {
    setFiles((currentFiles) => {
      const fileToRemove = currentFiles.find((file) => file.id === fileId);

      if (fileToRemove) {
        objectUrls.current?.revoke(fileToRemove.previewUrl);
      }

      return currentFiles.filter((file) => file.id !== fileId);
    });
  }

  function clearFiles() {
    folderRequest.current = null;
    validationRef.current?.abort();
    validationId.current += 1;
    setIsChecking(false);
    setCheckMessage("");
    objectUrls.current?.revokeAll();
    setFiles([]);
    setRejectedFiles([]);
  }

  function moveFile(fileId: string, direction: "up" | "down") {
    setFiles((currentFiles) => {
      const currentIndex = currentFiles.findIndex((file) => file.id === fileId);
      const nextIndex =
        direction === "up" ? currentIndex - 1 : currentIndex + 1;

      if (
        currentIndex < 0 ||
        nextIndex < 0 ||
        nextIndex >= currentFiles.length
      ) {
        return currentFiles;
      }

      return reorderFiles(currentFiles, currentIndex, nextIndex);
    });
  }

  function dropFile(targetFileId: string) {
    if (!draggedFileId || draggedFileId === targetFileId) {
      return;
    }

    setFiles((currentFiles) => {
      const fromIndex = currentFiles.findIndex(
        (file) => file.id === draggedFileId,
      );
      const toIndex = currentFiles.findIndex(
        (file) => file.id === targetFileId,
      );

      if (fromIndex < 0 || toIndex < 0) {
        return currentFiles;
      }

      return reorderFiles(currentFiles, fromIndex, toIndex);
    });
    setDraggedFileId(null);
  }

  function handleDragOver(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setDragActive(true);
  }

  function handleDragLeave(event: DragEvent<HTMLElement>) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return;
    }

    setDragActive(false);
  }

  async function handleDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragActive(false);
    await addFiles(event.dataTransfer.files);
  }

  const privacyNote = (
    <div
      className={cn(
        "flex items-center gap-1.5",
        tone === "soft"
          ? "justify-center text-center text-xs leading-4 text-zinc-600"
          : "mt-4 text-sm font-medium text-emerald-800",
      )}
      id={`${inputId}-privacy`}
    >
      <ShieldCheck
        aria-hidden="true"
        className={cn(
          "size-3.5 shrink-0",
          tone === "default" && "text-emerald-600",
        )}
      />
      <span>Files stay on your device</span>
    </div>
  );

  return (
    <div className="w-full">
      <section
        aria-busy={isChecking}
        aria-describedby={`${inputId}-helper ${inputId}-privacy`}
        aria-labelledby={`${inputId}-title`}
        className={cn(
          "group relative cursor-pointer text-center transition-all duration-200",
          "rounded-2xl border-2 border-dashed p-6 sm:p-8",
          tone === "soft" && "border px-3 py-6 sm:px-5 sm:py-7",
          dragActive
            ? "border-primary ring-primary/10 bg-red-50/50 ring-4"
            : tone === "soft"
              ? "bg-background hover:border-primary border-stone-300 hover:bg-red-50/50"
              : "border-border/90 bg-zinc-50/50 hover:border-zinc-400 hover:bg-zinc-50/80",
        )}
        onClick={(e) => {
          if (!(e.target as Element).closest("button,input")) {
            browse();
          }
        }}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          accept={accept}
          hidden
          id={inputId}
          multiple={multiple}
          onChange={(event) => {
            const input = event.currentTarget;
            if (!input.files) return;
            if (input.hasAttribute("webkitdirectory")) {
              const selected = new Map<File, string>();
              for (const file of Array.from(input.files)) {
                if (/\.pdf$/i.test(file.name)) {
                  selected.set(
                    file,
                    file.webkitRelativePath.replace(/^[^/]+\//, "") ||
                      file.name,
                  );
                  if (selected.size + files.length > 200) break;
                }
              }
              input.removeAttribute("webkitdirectory");
              input.value = "";
              void addDirectoryFiles(selected);
            } else {
              void addFiles(input.files);
            }
          }}
          type="file"
        />

        <div className="flex flex-col items-center">
          <span
            className={cn(
              "grid size-12 place-items-center rounded-2xl border border-zinc-200 bg-white text-zinc-900 shadow-2xs transition-transform group-hover:scale-105",
              tone === "soft" && "hidden",
            )}
          >
            <UploadCloud
              aria-hidden="true"
              className="group-hover:text-primary size-6 text-zinc-700 transition-colors"
            />
          </span>

          <h2
            id={`${inputId}-title`}
            className={cn(
              "mt-4 text-base font-semibold tracking-tight text-zinc-950",
              tone === "soft" && "mt-0 text-xl tracking-[-0.04em] sm:text-2xl",
            )}
          >
            {pdfOnly
              ? multiple
                ? "Drop PDF files here"
                : "Drop your PDF file here"
              : multiple
                ? "Drop files here"
                : "Drop your file here"}
            {tone === "default" && ", or browse"}
          </h2>

          <p
            className={cn(
              "mt-1 text-sm leading-6 text-zinc-700",
              tone === "soft" && "text-sm text-zinc-600",
            )}
            id={`${inputId}-helper`}
          >
            {tone === "soft"
              ? acceptedTypes.join(", ").toUpperCase()
              : getHelperText(acceptedTypes)}{" "}
            • Up to {formatFileSize(maxFileSizeBytes)}
            {multiple ? " per file" : ""}
          </p>

          <div
            className={
              tone === "soft"
                ? "mt-4 flex max-w-full flex-col items-center gap-2.5"
                : "mt-4 flex max-w-full flex-col items-center gap-1 sm:flex-row sm:flex-wrap sm:justify-center sm:gap-3"
            }
          >
            <Button
              aria-describedby={`${inputId}-helper`}
              className={cn(
                tone === "soft"
                  ? "min-h-11 rounded-xl px-4 text-sm font-semibold whitespace-nowrap"
                  : "min-h-11 px-5 text-base",
              )}
              disabled={isChecking}
              onClick={(e) => {
                e.stopPropagation();
                browse();
              }}
              size="sm"
              type="button"
            >
              {tone === "soft" && (
                <FilePlus2 aria-hidden="true" className="size-4" />
              )}
              {isChecking
                ? "Checking files…"
                : multiple
                  ? pdfOnly
                    ? "Choose PDFs"
                    : "Choose files"
                  : pdfOnly
                    ? "Choose PDF"
                    : "Choose file"}
            </Button>
            {tone === "soft" && privacyNote}
            {(allowDirectorySelection ?? (multiple && pdfOnly)) &&
            supportsDirectoryPicker ? (
              <Button
                className={cn(
                  "min-h-11",
                  tone === "soft" &&
                    "text-xs text-zinc-600 underline decoration-zinc-300 underline-offset-4",
                )}
                disabled={isChecking}
                onClick={(event) => {
                  event.stopPropagation();
                  void chooseDirectory();
                }}
                size="sm"
                type="button"
                variant="ghost"
              >
                Choose folder
              </Button>
            ) : null}
          </div>

          {tone === "default" && privacyNote}
        </div>
      </section>

      <div
        aria-live="polite"
        className={tone === "soft" ? "not-empty:mt-5" : "mt-5"}
      >
        {checkMessage ? (
          <p className="mb-3 text-xs leading-5 text-zinc-600" role="status">
            {checkMessage}
          </p>
        ) : null}
        {isChecking ? (
          <Button
            type="button"
            variant="secondary"
            onClick={() => validationRef.current?.abort()}
          >
            Cancel file checks
          </Button>
        ) : null}
        {selectedCount > 0 ? (
          <section
            aria-label="Selected file summary"
            className="rounded-xl border border-zinc-200 bg-white px-4 py-3"
            data-testid="file-preflight"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-zinc-950">
                  {isChecking
                    ? "Checking files…"
                    : preflight.blocked
                      ? "Selection needs attention"
                      : `${selectedCount} ${selectedCount === 1 ? "file" : "files"} ready`}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-600">
                  <span>{formatFileSize(preflight.inputBytes)} total</span>
                  {pageCountSummary ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{pageCountSummary}</span>
                    </>
                  ) : null}
                </p>
              </div>
              <Button
                className="h-7 shrink-0 px-2.5 text-xs text-zinc-500 hover:text-zinc-950"
                onClick={clearFiles}
                type="button"
                variant="ghost"
              >
                Clear all
              </Button>
            </div>
          </section>
        ) : null}

        {files.length > 0 ? (
          <ul className="mt-3 space-y-2.5">
            {files.map((file) => (
              <FileListItem
                file={file.file}
                isPasswordProtected={file.isPasswordProtected}
                key={file.id}
                isDragging={draggedFileId === file.id}
                name={file.relativePath ?? file.file.name}
                onDragEnd={() => setDraggedFileId(null)}
                onDragStart={
                  allowReorder ? () => setDraggedFileId(file.id) : undefined
                }
                onDrop={allowReorder ? () => dropFile(file.id) : undefined}
                onMoveDown={
                  allowReorder && files.at(-1)?.id !== file.id
                    ? () => moveFile(file.id, "down")
                    : undefined
                }
                onMoveUp={
                  allowReorder && files[0]?.id !== file.id
                    ? () => moveFile(file.id, "up")
                    : undefined
                }
                onRemove={() => removeFile(file.id)}
                pageCount={file.pageCount}
                previewUrl={file.previewUrl}
                note={
                  file.isPasswordProtected ? "Password protected" : undefined
                }
                size={formatFileSize(file.file.size)}
              />
            ))}
          </ul>
        ) : null}

        {selectedCount > 0 && (preflight.blocked || memoryWarning) ? (
          <p
            className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-5 text-amber-900"
            role="status"
          >
            {preflight.blocked
              ? "Select fewer files or split this job before processing."
              : "If processing slows down, try fewer files at a time or close unused tabs."}
          </p>
        ) : null}
        {selectedCount > 0 ? (
          <details className="group/details mt-4 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-600">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 font-medium text-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500 [&::-webkit-details-marker]:hidden">
              Processing details
              <ChevronDown
                aria-hidden="true"
                className="size-4 shrink-0 transition-transform group-open/details:rotate-180"
              />
            </summary>
            <div className="space-y-3 border-t border-zinc-200 px-4 py-3 leading-6">
              <dl className="grid gap-3 sm:grid-cols-2">
                <div>
                  <dt>Estimated memory use</dt>
                  <dd className="font-medium text-zinc-900">
                    {formatFileSize(preflight.estimateBytes)}
                  </dd>
                </div>
                <div>
                  <dt>Processing memory limit</dt>
                  <dd className="font-medium text-zinc-900">
                    {formatFileSize(preflight.budgetBytes)}
                  </dd>
                </div>
              </dl>
              {preflight.largestImagePixels > 0 ? (
                <p>
                  Largest declared image:{" "}
                  {(preflight.largestImagePixels / 1_000_000).toFixed(1)}{" "}
                  megapixels
                </p>
              ) : null}
              <p>
                Estimates are based on file information and vary by tool. Actual
                memory use can differ; this is not a measurement of available
                memory.
              </p>
              {memoryWarning ? <p>{memoryWarning}</p> : null}
            </div>
          </details>
        ) : null}

        {rejectedFiles.length > 0 ? (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="text-xs font-semibold text-red-900">
              Some files could not be added
            </p>
            <ul className="mt-2 space-y-1 text-xs text-red-800">
              {rejectedFiles.map((file) => (
                <li className="min-w-0" key={file.id}>
                  <span className="font-semibold">{file.name}:</span>{" "}
                  {file.message}
                </li>
              ))}
            </ul>
            {onReady && files.length > 0 ? (
              <Button
                className="mt-3"
                disabled={isChecking}
                onClick={() => onReady(files)}
                type="button"
                variant="secondary"
              >
                Continue with {files.length} accepted{" "}
                {files.length === 1 ? "file" : "files"}
              </Button>
            ) : null}
          </div>
        ) : null}
        {!isChecking && files.length > 0 && !preflight.blocked
          ? renderReadyContent?.(files, rejectedFiles.length)
          : null}
      </div>
    </div>
  );
}

function getPageCountSummary(files: LocalUploadedFile[]) {
  const pages = files.reduce((sum, entry) => sum + (entry.pageCount ?? 0), 0);
  if (files.every((entry) => entry.pageCount !== undefined)) {
    return `${pages} ${pages === 1 ? "page" : "pages"}`;
  }
  if (pages > 0) return `${pages} ${pages === 1 ? "page" : "pages"} counted`;
  return files.some(
    ({ file }) => file.type === "application/pdf" || /\.pdf$/i.test(file.name),
  )
    ? "Page count unavailable"
    : null;
}

function createLocalFileId(file: File) {
  return `${createFileFingerprint(file)}::${Math.random().toString(36).slice(2, 9)}`;
}

function reorderFiles<T>(list: T[], from: number, to: number): T[] {
  const result = [...list];
  const [removed] = result.splice(from, 1);
  if (removed !== undefined) {
    result.splice(to, 0, removed);
  }
  return result;
}

function getHelperText(acceptedTypes: readonly AcceptedFileType[]) {
  if (acceptedTypes.length === 1 && acceptedTypes[0] === "pdf") {
    return "Supports standard PDF documents";
  }

  const uppercase = acceptedTypes.map((type) => type.toUpperCase());
  return `Supports ${uppercase.join(", ")}`;
}

function subscribeToDirectoryPickerAvailability() {
  return () => {};
}
