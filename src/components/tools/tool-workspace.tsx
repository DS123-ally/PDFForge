"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { LocalQueueStatus } from "@/components/tools/local-job-controls";
import { ComparePdfWorkspace } from "@/components/tools/compare-pdf-workspace";
import { AnnotatePdfWorkspace } from "@/components/tools/annotate-pdf-workspace";
import { WorkspaceOptions } from "@/components/tools/workspace-panels";

import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { PdfViewer } from "@/components/pdf/pdf-viewer";
import { PrivacyNotice } from "@/components/pdf/privacy-notice";
import { DownloadResultCard } from "@/components/tools/download-result-card";
import { EditPrivacyWorkspace } from "@/components/tools/edit-privacy-workspace";
import { FindRedactWorkspace } from "@/components/tools/find-redact-workspace";
import { ImagesToPdfWorkspace } from "@/components/tools/images-to-pdf-workspace";
import { MobileActionBar } from "@/components/tools/mobile-action-bar";
import { OrganizePdfWorkspace } from "@/components/tools/organize-pdf-workspace";
import { BookmarkWorkspace } from "@/components/tools/bookmark-workspace";
import { FillFormWorkspace } from "@/components/tools/fill-form-workspace";
import { IdCardSheetWorkspace } from "@/components/tools/id-card-sheet-workspace";
import { DocumentPacketWorkspace } from "@/components/tools/document-packet-workspace";
import { PrintReadinessWorkspace } from "@/components/tools/print-readiness-workspace";
import { CompressPdfWorkspace } from "@/components/tools/compress-pdf-workspace";
import { CropPdfWorkspace } from "@/components/tools/crop-pdf-workspace";
import { RepairPdfWorkspace } from "@/components/tools/repair-pdf-workspace";
import { ConvertDocumentWorkspace } from "@/components/tools/convert-document-workspace";
import { SourceToPdfWorkspace } from "@/components/tools/source-to-pdf-workspace";
import { PdfToImagesWorkspace } from "@/components/tools/pdf-to-images-workspace";
import { PrivacyInspectorWorkspace } from "@/components/tools/privacy-inspector-workspace";
import { PrivacyRiskScannerWorkspace } from "@/components/tools/privacy-risk-scanner-workspace";
import { ProcessingCard } from "@/components/tools/processing-card";
import { RecipeWorkspace } from "@/components/tools/recipe-workspace";
import { ScanDocumentWorkspace } from "@/components/tools/scan-document-workspace";
import { DocumentIntegrityWorkspace } from "@/components/tools/document-integrity-workspace";
import { GstInvoiceWorkspace } from "@/components/tools/gst-invoice-workspace";
import { RedactPdfWorkspace } from "@/components/tools/redact-pdf-workspace";
import { SecurityWorkspace } from "@/components/tools/security-workspace";
import { SplitPdfWorkspace } from "@/components/tools/split-pdf-workspace";
import { Button } from "@/components/ui/button";
import type { ToolDefinition } from "@/config/tools";
import { usePdfWorkerProcessor } from "@/hooks/use-pdf-worker-processor";
import { createDownload } from "@/lib/files/create-download";
import { createOutputName } from "@/lib/files/create-output-name";
import { rememberTool } from "@/lib/tools/recent-tools";

export function ToolWorkspace({ tool }: { tool: ToolDefinition }) {
  useEffect(() => {
    rememberTool(tool.slug);
  }, [tool.slug]);

  return (
    <>
      <LocalQueueStatus />
      <ToolContent tool={tool} />
    </>
  );
}

function ToolContent({ tool }: { tool: ToolDefinition }) {
  if (tool.slug === "id-card-sheet") return <IdCardSheetWorkspace />;
  if (tool.slug === "fill-pdf-forms") return <FillFormWorkspace />;
  if (tool.slug === "document-packet") return <DocumentPacketWorkspace />;
  if (tool.slug === "print-readiness") return <PrintReadinessWorkspace />;
  if (tool.slug === "bookmark-editor") return <BookmarkWorkspace />;
  if (tool.slug === "compare-pdf") return <ComparePdfWorkspace />;
  if (tool.slug === "annotate-pdf") return <AnnotatePdfWorkspace />;
  if (tool.slug === "merge-pdf") {
    return <GenericToolWorkspace tool={tool} />;
  }

  if (tool.slug === "compress-pdf") {
    return <CompressPdfWorkspace />;
  }

  if (tool.slug === "repair-pdf") {
    return <RepairPdfWorkspace />;
  }

  if (tool.slug === "crop-pdf") {
    return <CropPdfWorkspace />;
  }

  if (tool.slug === "split-pdf") {
    return <SplitPdfWorkspace />;
  }

  if (tool.slug === "organize-pdf") {
    return <OrganizePdfWorkspace />;
  }

  if (tool.slug === "document-integrity") {
    return <DocumentIntegrityWorkspace />;
  }

  if (tool.slug === "gst-invoice") {
    return <GstInvoiceWorkspace />;
  }

  if (tool.slug === "scan-document") {
    return <ScanDocumentWorkspace />;
  }

  if (tool.slug === "images-to-pdf") {
    return <ImagesToPdfWorkspace />;
  }

  if (tool.slug === "pdf-to-images") {
    return <PdfToImagesWorkspace />;
  }

  if (
    tool.slug === "pdf-to-word" ||
    tool.slug === "pdf-to-excel" ||
    tool.slug === "pdf-to-ppt" ||
    tool.slug === "pdf-to-html"
  ) {
    return <ConvertDocumentWorkspace slug={tool.slug} />;
  }

  if (
    tool.slug === "word-to-pdf" ||
    tool.slug === "excel-to-pdf" ||
    tool.slug === "powerpoint-to-pdf" ||
    tool.slug === "markdown-to-pdf" ||
    tool.slug === "csv-to-pdf"
  ) {
    return <SourceToPdfWorkspace slug={tool.slug} />;
  }

  if (tool.slug === "privacy-risk-scanner") {
    return <PrivacyRiskScannerWorkspace />;
  }

  if (tool.slug === "privacy-inspector") {
    return <PrivacyInspectorWorkspace />;
  }

  if (tool.slug === "private-recipes") {
    return <RecipeWorkspace />;
  }

  if (isPhaseNineTool(tool.slug)) {
    return <EditPrivacyWorkspace tool={tool} />;
  }

  if (isPhaseTenSecurityTool(tool.slug)) {
    return <SecurityWorkspace tool={tool} />;
  }

  if (tool.slug === "find-redact-pii") {
    return <FindRedactWorkspace />;
  }

  if (tool.slug === "redact-pdf") {
    return <RedactPdfWorkspace />;
  }

  return <GenericToolWorkspace tool={tool} />;
}

function isPhaseNineTool(slug: string) {
  return [
    "rotate-pdf",
    "add-watermark",
    "add-page-numbers",
    "add-headers-footers",
    "remove-metadata",
    "view-metadata",
    "extract-text",
  ].includes(slug);
}

function isPhaseTenSecurityTool(slug: string) {
  return ["password-protect-pdf", "unlock-pdf", "flatten-pdf"].includes(slug);
}

function GenericToolWorkspace({ tool }: { tool: ToolDefinition }) {
  const [files, setFiles] = useState<LocalUploadedFile[]>([]);
  const [clearSignal, setClearSignal] = useState(0);
  const processor = usePdfWorkerProcessor();
  const handleFilesChange = useCallback((nextFiles: LocalUploadedFile[]) => {
    setFiles(nextFiles);
  }, []);
  const previewFile = useMemo(() => {
    if (!tool.acceptedFileTypes.includes("pdf")) {
      return null;
    }

    return (
      files.find((selectedFile) => isPdfFile(selectedFile.file))?.file ?? null
    );
  }, [files, tool.acceptedFileTypes]);
  const isMergeTool = tool.slug === "merge-pdf";
  const canPrepare =
    files.length >= (isMergeTool ? 2 : 1) &&
    processor.state.status !== "processing";
  const actionLabel = getActionLabel(tool);

  function startLocalPreparation() {
    void processor.start(files, isMergeTool ? "merge" : "prepare");
  }

  function downloadMergedPdf() {
    if (!processor.state.result?.outputBytes) {
      return;
    }

    createDownload(processor.state.result.outputBytes, {
      filename:
        processor.state.result.filename ??
        createOutputName(files[0]?.file.name ?? "merged.pdf", {
          suffix: "merged",
        }),
    });
  }

  function processAnotherGroup() {
    processor.reset();
    setClearSignal((currentSignal) => currentSignal + 1);
  }

  return (
    <div className="pb-24 md:pb-0">
      <FileUploader
        handoffTool={tool.slug}
        acceptedTypes={tool.acceptedFileTypes}
        allowReorder={isMergeTool}
        clearSignal={clearSignal}
        multiple={tool.acceptsMultiple}
        onFilesChange={handleFilesChange}
      />
      {isMergeTool && files.length === 1 ? (
        <p className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm leading-6 text-zinc-700">
          Add at least one more PDF to merge documents.
        </p>
      ) : null}
      <WorkspaceOptions>
        <p className="mt-3 text-sm leading-6 text-zinc-600">
          Arrange the files in the order shown, then combine them into a single
          PDF.
        </p>
        <div className="mt-5 hidden justify-end md:flex">
          <Button
            disabled={!canPrepare}
            onClick={startLocalPreparation}
            type="button"
          >
            {actionLabel}
          </Button>
        </div>
      </WorkspaceOptions>
      {processor.state.status !== "idle" &&
      processor.state.status !== "success" ? (
        <div className="mt-8">
          <ProcessingCard
            onCancel={processor.cancel}
            onRetry={processor.retry}
            onReset={processor.reset}
            state={processor.state}
          />
        </div>
      ) : null}
      {processor.state.status === "success" &&
      processor.state.result?.outputBytes ? (
        <div className="mt-8">
          <DownloadResultCard
            description={`${processor.state.result.fileCount} files merged into ${processor.state.result.totalPages} pages.`}
            downloadLabel="Download merged PDF"
            onDownload={downloadMergedPdf}
            onProcessAnother={processAnotherGroup}
            title="Your merged PDF is ready"
          />
        </div>
      ) : null}
      {previewFile ? <PdfViewer file={previewFile} /> : null}
      <div className="mt-7">
        <PrivacyNotice />
      </div>
      <MobileActionBar
        disabled={!canPrepare}
        label={actionLabel}
        onClick={startLocalPreparation}
        visible={files.length > 0}
      />
    </div>
  );
}

function isPdfFile(file: File) {
  return (
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
  );
}

function getActionLabel(tool: ToolDefinition) {
  if (tool.slug === "merge-pdf") {
    return "Merge PDFs";
  }

  return `Prepare ${tool.title}`;
}
