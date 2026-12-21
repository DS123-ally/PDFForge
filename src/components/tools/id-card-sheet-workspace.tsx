"use client";
import { ChristmasDownloadCelebration } from "./christmas-download-celebration";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { PdfViewer } from "@/components/pdf/pdf-viewer";
import { PrivacyNotice } from "@/components/pdf/privacy-notice";
import { Button } from "@/components/ui/button";
import { useLocalOperation } from "@/hooks/use-local-operation";
import { createDownload } from "@/lib/files/create-download";
import { registerTemporaryCleanup } from "@/lib/privacy/temporary-data";
import {
  defaultIdCardSheetOptions,
  validateIdCardSheetOptions,
  type IdCardSheetOptions,
} from "@/lib/pdf/id-card-sheet";
import { LocalJobControls } from "./local-job-controls";
import { WorkspaceOptions, WorkspacePreview } from "./workspace-panels";

type Rotation = 0 | 90 | 180 | 270;
const inputClass =
  "mt-1 block min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base";
const imageTypes = ["image"] as const;

export function IdCardSheetWorkspace() {
  const [generation, setGeneration] = useState(0);
  const reset = useCallback(() => setGeneration((value) => value + 1), []);
  useEffect(() => registerTemporaryCleanup(reset), [reset]);
  return (
    <>
      <SheetEditor key={generation} onReset={reset} />
      <PrivacyNotice />
    </>
  );
}

function SheetEditor({ onReset }: { onReset: () => void }) {
  const [front, setFront] = useState<LocalUploadedFile>();
  const [back, setBack] = useState<LocalUploadedFile>();
  const [frontRotation, setFrontRotation] = useState<Rotation>(0);
  const [backRotation, setBackRotation] = useState<Rotation>(0);
  const [options, setOptions] = useState<IdCardSheetOptions>({
    ...defaultIdCardSheetOptions,
  });
  const [output, setOutput] = useState<File | null>(null);
  const job = useLocalOperation(front?.id, back?.id);

  const changeFront = useCallback((files: LocalUploadedFile[]) => {
    setFront(files[0]);
    setFrontRotation(0);
    setOutput(null);
  }, []);
  const changeBack = useCallback((files: LocalUploadedFile[]) => {
    setBack(files[0]);
    setBackRotation(0);
    setOutput(null);
  }, []);
  function update(patch: Partial<IdCardSheetOptions>) {
    setOptions((current) => ({ ...current, ...patch }));
    setOutput(null);
  }
  let validation = "";
  try {
    validateIdCardSheetOptions(options, back ? 2 : 1);
  } catch (error) {
    validation =
      error instanceof Error ? error.message : "Check the sheet dimensions.";
  }

  async function build() {
    if (!front || validation || job.busy) return;
    setOutput(null);
    try {
      const selected = [front, ...(back ? [back] : [])];
      const bytes = await job.run(
        selected.map((item) => item.file),
        "pdf",
        async ({ checkpoint, report }) => {
          const { blobToImageData, imageDataToPngBlob } =
            await import("@/lib/scan/canvas");
          const { buildIdCardSheet } = await import("@/lib/pdf/id-card-sheet");
          const images = [];
          for (let index = 0; index < selected.length; index++) {
            await checkpoint();
            report(
              index,
              selected.length + 1,
              "Preparing card images locally…",
            );
            // Normalize camera orientation and discard source image metadata.
            const pixels = await blobToImageData(selected[index].file);
            await checkpoint();
            const png = await imageDataToPngBlob(pixels);
            images.push({
              bytes: await png.arrayBuffer(),
              mimeType: "image/png",
              rotation: index === 0 ? frontRotation : backRotation,
            });
          }
          report(
            selected.length,
            selected.length + 1,
            "Arranging the A4 sheet…",
          );
          return buildIdCardSheet(images, options, checkpoint);
        },
      );
      if (bytes)
        setOutput(
          new File([new Uint8Array(bytes).buffer], "id-card-sheet.pdf", {
            type: "application/pdf",
          }),
        );
    } catch {
      /* LocalJobControls shows the actionable error and retry. */
    }
  }

  return (
    <>
      <fieldset
        disabled={job.busy}
        className="grid min-w-0 gap-5 lg:grid-cols-2"
      >
        <SideUpload
          name="Front"
          selected={front}
          rotation={frontRotation}
          onFilesChange={changeFront}
          onRotate={() => {
            setFrontRotation((value) => ((value + 90) % 360) as Rotation);
            setOutput(null);
          }}
        />
        <SideUpload
          name="Back"
          selected={back}
          rotation={backRotation}
          onFilesChange={changeBack}
          onRotate={() => {
            setBackRotation((value) => ((value + 90) % 360) as Rotation);
            setOutput(null);
          }}
        />
      </fieldset>
      <WorkspaceOptions>
        <section
          className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4"
          aria-label="ID sheet settings"
        >
          <h2 className="text-lg font-bold">Arrange your ID card sheet</h2>
          <p className="text-sm text-zinc-600">
            Add the front image and an optional back image. Each side fits
            inside the chosen size without stretching or cropping.
          </p>
          <fieldset disabled={job.busy} className="min-w-0 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm font-semibold">
                Card width (mm)
                <input
                  className={inputClass}
                  type="number"
                  min={10}
                  max={190}
                  step={0.1}
                  value={
                    Number.isNaN(options.cardWidthMm) ? "" : options.cardWidthMm
                  }
                  onChange={(event) =>
                    update({ cardWidthMm: event.target.valueAsNumber })
                  }
                />
              </label>
              <label className="text-sm font-semibold">
                Card height (mm)
                <input
                  className={inputClass}
                  type="number"
                  min={10}
                  max={257}
                  step={0.1}
                  value={
                    Number.isNaN(options.cardHeightMm)
                      ? ""
                      : options.cardHeightMm
                  }
                  onChange={(event) =>
                    update({ cardHeightMm: event.target.valueAsNumber })
                  }
                />
              </label>
            </div>
            <label className="block text-sm font-semibold">
              Layout
              <select
                className={inputClass}
                value={options.layout}
                onChange={(event) =>
                  update({
                    layout: event.target.value as IdCardSheetOptions["layout"],
                  })
                }
              >
                <option value="vertical">Front above back</option>
                <option value="horizontal">Side by side</option>
              </select>
            </label>
            <label className="block text-sm font-semibold">
              Placement on A4
              <select
                className={inputClass}
                value={options.alignment}
                onChange={(event) =>
                  update({
                    alignment: event.target
                      .value as IdCardSheetOptions["alignment"],
                  })
                }
              >
                <option value="top">Near the top</option>
                <option value="center">Center of page</option>
              </select>
            </label>
            <label className="block text-sm font-semibold">
              Gap between sides (mm)
              <input
                className={inputClass}
                type="number"
                min={0}
                max={50}
                step={1}
                value={Number.isNaN(options.gapMm) ? "" : options.gapMm}
                onChange={(event) =>
                  update({ gapMm: event.target.valueAsNumber })
                }
              />
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={options.showLabels}
                onChange={(event) =>
                  update({ showLabels: event.target.checked })
                }
              />
              Show Front and Back labels
            </label>
            {validation && (
              <p role="alert" className="text-sm text-red-700">
                {validation}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={!front || !!validation || job.busy}
                onClick={build}
              >
                Build ID card sheet
              </Button>
              <Button type="button" variant="secondary" onClick={onReset}>
                Start over
              </Button>
            </div>
          </fieldset>
          <LocalJobControls job={job} onRetry={build} />
          {output && (
            <div className="space-y-3">
              <h3 className="font-semibold" role="status">
                Your ID card sheet is ready
              </h3>
              <p className="text-sm">
                A4 portrait · 1 page. Print at Actual size (100%); turn off Fit
                to page to preserve the chosen dimensions.
              </p>
              <ChristmasDownloadCelebration browserOnly result={output}>
                <Button
                  type="button"
                  onClick={() =>
                    createDownload(output, { filename: output.name })
                  }
                >
                  Download ID card sheet
                </Button>
              </ChristmasDownloadCelebration>
            </div>
          )}
        </section>
      </WorkspaceOptions>
      {output ? (
        <PdfViewer file={output} />
      ) : (
        <WorkspacePreview>
          <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-8 text-center text-sm text-zinc-600">
            Build your sheet to preview the exact A4 PDF here. Changing an image
            or setting clears the previous result.
          </div>
        </WorkspacePreview>
      )}
    </>
  );
}

function SideUpload({
  name,
  selected,
  rotation,
  onFilesChange,
  onRotate,
}: {
  name: "Front" | "Back";
  selected?: LocalUploadedFile;
  rotation: Rotation;
  onFilesChange: (files: LocalUploadedFile[]) => void;
  onRotate: () => void;
}) {
  return (
    <section aria-label={name + " image"} className="min-w-0 space-y-3">
      <h2 className="font-semibold">
        {name} image{name === "Back" ? " (optional)" : ""}
      </h2>
      <FileUploader
        acceptedTypes={imageTypes}
        maxFileSizeBytes={25 * 1024 * 1024}
        onFilesChange={onFilesChange}
      />
      {selected && (
        <>
          <div className="flex h-52 items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-white">
            <Image
              unoptimized
              src={selected.previewUrl}
              alt={name + " image preview"}
              width={180}
              height={112}
              className="h-28 w-44 object-contain"
              style={{ transform: "rotate(-" + rotation + "deg)" }}
            />
          </div>
          <Button type="button" variant="secondary" onClick={onRotate}>
            Rotate {name.toLowerCase()} left
          </Button>
          <p className="text-xs text-zinc-600">Rotation: {rotation}° left</p>
        </>
      )}
    </section>
  );
}
