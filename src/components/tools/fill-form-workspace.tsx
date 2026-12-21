"use client";
import { ChristmasDownloadCelebration } from "./christmas-download-celebration";

import { useEffect, useState } from "react";
import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { PdfViewer } from "@/components/pdf/pdf-viewer";
import { PrivacyNotice } from "@/components/pdf/privacy-notice";
import { Button } from "@/components/ui/button";
import { ContinueWithPdf } from "./continue-with-pdf";
import { EditorNavigationGuard } from "./editor-navigation-guard";
import { useLocalOperation } from "@/hooks/use-local-operation";
import { createDownload } from "@/lib/files/create-download";
import { type FormField, type FormValue } from "@/lib/pdf/fill-form";
import { registerTemporaryCleanup } from "@/lib/privacy/temporary-data";
import { requestEditorSwitch } from "@/lib/tools/request-editor-switch";
import { WorkspaceOptions } from "./workspace-panels";
import { LocalJobControls } from "./local-job-controls";
import { FormFontPicker } from "./form-font-picker";
import { AnnotatePdfWorkspace } from "./annotate-pdf-workspace";
import { XfaFormWorkspace } from "./xfa-form-workspace";

const inputClass =
  "mt-1 block min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base disabled:bg-zinc-100";
export function FillFormWorkspace() {
  const [files, setFiles] = useState<LocalUploadedFile[]>([]);
  const [clearSignal, setClearSignal] = useState(0);
  useEffect(
    () => registerTemporaryCleanup(() => setClearSignal((value) => value + 1)),
    [],
  );
  return (
    <>
      <FileUploader
        acceptedTypes={["pdf"]}
        clearSignal={clearSignal}
        onFilesChange={setFiles}
      />
      {files[0] && <Editor key={files[0].id} file={files[0].file} />}
      <PrivacyNotice />
    </>
  );
}

function Editor({ file }: { file: File }) {
  const [fields, setFields] = useState<FormField[] | null>(null);
  const [changes, setChanges] = useState<Map<string, FormValue>>(new Map());
  const [saved, setSaved] = useState<{
    file: File;
    changes: Map<string, FormValue>;
    font?: Uint8Array;
  } | null>(null);
  const [csv, setCsv] = useState<File | null>(null);
  const [batch, setBatch] = useState<{
    archive: ArrayBuffer;
    count: number;
  } | null>(null);
  const [lastAction, setLastAction] = useState<"save" | "batch">("save");
  const [error, setError] = useState("");
  const [customFont, setCustomFont] = useState<Uint8Array>();
  const [placementMode, setPlacementMode] = useState(false);
  const [xfa, setXfa] = useState(false);
  const job = useLocalOperation(file);
  const matchesSaved =
    saved &&
    saved.font === customFont &&
    (saved.changes === changes ||
      (saved.changes.size === changes.size &&
        Array.from(changes).every(
          ([name, value]) =>
            JSON.stringify(value) === JSON.stringify(saved.changes.get(name)),
        )));
  const output = matchesSaved ? saved.file : null;
  const unsaved = saved ? !matchesSaved : changes.size > 0;
  useEffect(() => {
    let active = true;
    import("@/lib/pdf/fill-form")
      .then(({ readFormFields }) => readFormFields(file))
      .then((result) => {
        if (active) setFields(result);
      })
      .catch((e: unknown) => {
        if (active && e instanceof Error && e.message === "XFA_FORM") {
          setXfa(true);
          return;
        }
        if (active)
          setError(
            e instanceof Error
              ? e.message
              : "This PDF's form fields could not be read.",
          );
      });
    return () => {
      active = false;
    };
  }, [file]);

  function update(field: FormField, value: FormValue) {
    setChanges((previous) => {
      const next = new Map(previous);
      if (JSON.stringify(field.value) === JSON.stringify(value))
        next.delete(field.name);
      else next.set(field.name, value);
      return next;
    });
    setError("");
  }
  async function save() {
    setLastAction("save");
    setError("");
    try {
      const result = await job.run([file], "pdf", async ({ checkpoint }) => {
        const { fillForm } = await import("@/lib/pdf/fill-form");
        return fillForm(file, changes, checkpoint, { customFont });
      });
      if (result)
        setSaved({
          changes,
          font: customFont,
          file: new File(
            [new Uint8Array(result).buffer],
            file.name.replace(/\.pdf$/i, "") + "-filled.pdf",
            { type: "application/pdf" },
          ),
        });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "The filled PDF could not be saved.",
      );
    }
  }
  async function saveBatch() {
    if (!csv || !fields) return;
    setLastAction("batch");
    setError("");
    setBatch(null);
    try {
      const result = await job.run([file, csv], "batch", async (context) => {
        const { fillFormBatch } = await import("@/lib/pdf/fill-form-batch");
        return fillFormBatch(file, csv, fields, context, { customFont });
      });
      if (result) setBatch(result);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "The batch could not be filled.",
      );
    }
  }
  const editable =
    fields?.filter((field) => field.kind !== "unsupported" && !field.readOnly)
      .length ?? 0;
  if (xfa) return <XfaFormWorkspace file={file} />;
  if (placementMode)
    return (
      <>
        <WorkspaceOptions>
          <Button
            variant="secondary"
            onClick={() => requestEditorSwitch(() => setPlacementMode(false))}
          >
            Back to form fields
          </Button>
        </WorkspaceOptions>
        <AnnotatePdfWorkspace initialFile={file} />
      </>
    );
  return (
    <>
      {unsaved && <EditorNavigationGuard />}
      <WorkspaceOptions>
        <section className="my-5 space-y-4 rounded-xl border border-zinc-200 bg-white p-4">
          <h2 className="text-lg font-bold">Fill existing form fields</h2>
          <p className="text-sm text-zinc-600">
            Edit the fields below, then save to update the preview. Fields
            remain editable in the downloaded PDF. Required fields are marked;
            you can save a partially filled form.
          </p>
          <p className="text-sm text-zinc-600">
            Text, checkboxes, radio buttons, dropdowns, and list boxes are
            supported.
          </p>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          {!fields && !error && <p role="status">Reading form fields…</p>}
          {fields?.length === 0 && (
            <p>
              This PDF has no fillable fields. Place text, marks, or a signature
              on the page to fill a flat or scanned form. These additions are
              saved as page content.
            </p>
          )}
          {fields?.length === 0 && (
            <Button onClick={() => setPlacementMode(true)}>
              Fill flat or scanned form
            </Button>
          )}
          {fields && fields.length > 0 && !editable && (
            <p>This PDF has no supported editable fields.</p>
          )}
          <fieldset disabled={job.busy} className="min-w-0 space-y-4">
            {editable > 0 && (
              <FormFontPicker
                disabled={job.busy}
                onChange={(font) => {
                  setCustomFont(font);
                  setBatch(null);
                }}
              />
            )}
            {fields?.some(
              (field) => field.kind === "text" && field.password,
            ) && (
              <p className="text-sm text-zinc-600">
                Password fields are masked on screen and in the preview. Their
                values remain stored in the PDF; masking does not encrypt the
                file.
              </p>
            )}
            {fields?.map((field, index) => {
              const id = "form-field-" + index;
              const value = changes.get(field.name) ?? field.value;
              const label =
                field.name +
                (field.required ? " (required)" : "") +
                (field.readOnly ? " (read-only)" : "");
              return (
                <div key={field.name} className="space-y-1">
                  {field.kind === "unsupported" ? (
                    <p className="text-sm text-zinc-600">
                      {label} — unsupported field; kept unchanged.
                    </p>
                  ) : field.kind === "checkbox" ? (
                    <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
                      <input
                        type="checkbox"
                        checked={value === true}
                        disabled={field.readOnly}
                        onChange={(e) => update(field, e.target.checked)}
                      />
                      {label}
                    </label>
                  ) : field.kind === "radio" ? (
                    <fieldset
                      disabled={field.readOnly}
                      className="space-y-2 rounded border border-zinc-200 p-3"
                    >
                      <legend className="text-sm font-semibold">{label}</legend>
                      {field.options.map((option) => (
                        <label
                          key={option}
                          className="flex min-h-9 items-center gap-2"
                        >
                          <input
                            type="radio"
                            name={id}
                            value={option}
                            checked={value === option}
                            onChange={() => update(field, option)}
                          />
                          {option}
                        </label>
                      ))}
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={field.readOnly}
                        onClick={() => update(field, "")}
                      >
                        Clear {field.name}
                      </Button>
                    </fieldset>
                  ) : (
                    <>
                      <label
                        htmlFor={id}
                        className="block text-sm font-semibold break-words"
                      >
                        {label}
                      </label>
                      {field.kind === "text" ? (
                        field.multiline && !field.password ? (
                          <textarea
                            id={id}
                            className={inputClass}
                            rows={4}
                            value={value as string}
                            maxLength={field.maxLength}
                            disabled={field.readOnly}
                            onChange={(e) => update(field, e.target.value)}
                          />
                        ) : (
                          <input
                            id={id}
                            className={inputClass}
                            type={field.password ? "password" : "text"}
                            value={value as string}
                            maxLength={field.maxLength}
                            disabled={field.readOnly}
                            onChange={(e) => update(field, e.target.value)}
                          />
                        )
                      ) : field.kind === "dropdown" &&
                        field.editable &&
                        !field.multiple ? (
                        <>
                          <input
                            id={id}
                            list={id + "-choices"}
                            className={inputClass}
                            value={
                              field.options.find(
                                (option) =>
                                  option.value === (value as string[])[0],
                              )?.label ??
                              (value as string[])[0] ??
                              ""
                            }
                            disabled={field.readOnly}
                            onChange={(e) =>
                              update(
                                field,
                                e.target.value
                                  ? [
                                      field.options.find(
                                        (option) =>
                                          option.label === e.target.value,
                                      )?.value ?? e.target.value,
                                    ]
                                  : [],
                              )
                            }
                          />
                          <datalist id={id + "-choices"}>
                            {field.options.map((option) => (
                              <option key={option.value} value={option.label} />
                            ))}
                          </datalist>
                        </>
                      ) : (
                        <>
                          <select
                            id={id}
                            className={inputClass}
                            multiple={field.multiple}
                            size={
                              field.kind === "list"
                                ? Math.min(8, Math.max(3, field.options.length))
                                : undefined
                            }
                            value={
                              field.multiple
                                ? (value as string[]).map((entry) =>
                                    JSON.stringify(entry),
                                  )
                                : (value as string[]).length
                                  ? JSON.stringify((value as string[])[0])
                                  : ""
                            }
                            disabled={field.readOnly}
                            onChange={(e) =>
                              update(
                                field,
                                Array.from(e.target.selectedOptions)
                                  .filter(
                                    (option) => option.dataset.empty !== "true",
                                  )
                                  .map(
                                    (option) =>
                                      JSON.parse(option.value) as string,
                                  ),
                              )
                            }
                          >
                            {!field.multiple && (
                              <option value="" data-empty="true">
                                No selection
                              </option>
                            )}
                            {[
                              ...field.options,
                              ...(value as string[])
                                .filter(
                                  (entry) =>
                                    !field.options.some(
                                      (option) => option.value === entry,
                                    ),
                                )
                                .map((entry) => ({
                                  value: entry,
                                  label: entry,
                                })),
                            ].map((option) => (
                              <option
                                key={option.value}
                                value={JSON.stringify(option.value)}
                              >
                                {option.label || "(empty option)"}
                              </option>
                            ))}
                          </select>
                          {field.multiple && (
                            <p className="text-xs text-zinc-600">
                              Use Ctrl (Windows) or Command (Mac) to select or
                              deselect multiple options.
                            </p>
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              );
            })}
            {editable > 0 && (
              <Button type="button" disabled={job.busy} onClick={save}>
                Save filled PDF
              </Button>
            )}
          </fieldset>
          {editable > 0 && (
            <details className="rounded-lg border border-zinc-200 p-3">
              <summary className="cursor-pointer font-semibold">
                Fill multiple copies from CSV
              </summary>
              <fieldset className="mt-3 space-y-3 text-sm" disabled={job.busy}>
                <p>
                  Use exact editable field names as column headers. Each data
                  row fills a fresh copy of the original PDF. Empty cells keep
                  the original value; edits made above apply only to the single
                  copy.
                </p>
                <p>
                  Use true or false for checkboxes and one option per choice
                  field. Choose a UTF-8 CSV up to 1 MB with up to 100 data rows.
                </p>
                <label className="block font-semibold">
                  CSV answers
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className={inputClass}
                    onChange={(event) => {
                      setCsv(event.target.files?.[0] ?? null);
                      setBatch(null);
                      setError("");
                    }}
                  />
                </label>
                <Button
                  type="button"
                  disabled={!csv || job.busy}
                  onClick={saveBatch}
                >
                  Build filled PDFs
                </Button>
              </fieldset>
              {batch && (
                <div className="mt-3" role="status">
                  <ChristmasDownloadCelebration browserOnly result={batch}>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() =>
                        createDownload(batch.archive, {
                          sourceName: file.name,
                          suffix: "filled",
                          extension: ".zip",
                        })
                      }
                    >
                      Download {batch.count} filled{" "}
                      {batch.count === 1 ? "PDF" : "PDFs"} as ZIP
                    </Button>
                  </ChristmasDownloadCelebration>
                </div>
              )}
            </details>
          )}
          <LocalJobControls
            job={job}
            onRetry={lastAction === "batch" ? saveBatch : save}
          />
          {output && (
            <div className="space-y-3">
              <p role="status">
                Your filled PDF is ready. Review the saved preview before
                downloading.
              </p>
              <ChristmasDownloadCelebration browserOnly result={output}>
                <Button
                  type="button"
                  onClick={() =>
                    createDownload(output, { filename: output.name })
                  }
                >
                  Download filled PDF
                </Button>
              </ChristmasDownloadCelebration>
              <ContinueWithPdf file={output} />
            </div>
          )}
        </section>
      </WorkspaceOptions>
      <PdfViewer file={output ?? file} />
    </>
  );
}
