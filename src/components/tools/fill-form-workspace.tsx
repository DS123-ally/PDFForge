"use client";

import { useEffect, useState } from "react";
import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { PdfViewer } from "@/components/pdf/pdf-viewer";
import { PrivacyNotice } from "@/components/pdf/privacy-notice";
import { Button } from "@/components/ui/button";
import { useLocalOperation } from "@/hooks/use-local-operation";
import { createDownload } from "@/lib/files/create-download";
import { type FormField, type FormValue } from "@/lib/pdf/fill-form";
import { WorkspaceOptions } from "./workspace-panels";
import { LocalJobControls } from "./local-job-controls";

const inputClass =
  "mt-1 block min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base disabled:bg-zinc-100";
export function FillFormWorkspace() {
  const [files, setFiles] = useState<LocalUploadedFile[]>([]);
  return (
    <>
      <FileUploader acceptedTypes={["pdf"]} onFilesChange={setFiles} />
      {files[0] && <Editor key={files[0].id} file={files[0].file} />}
      <PrivacyNotice />
    </>
  );
}

function Editor({ file }: { file: File }) {
  const [fields, setFields] = useState<FormField[] | null>(null);
  const [changes, setChanges] = useState<Map<string, FormValue>>(new Map());
  const [output, setOutput] = useState<File | null>(null);
  const [error, setError] = useState("");
  const job = useLocalOperation(file);
  useEffect(() => {
    let active = true;
    import("@/lib/pdf/fill-form")
      .then(({ readFormFields }) => readFormFields(file))
      .then((result) => {
        if (active) setFields(result);
      })
      .catch((e: unknown) => {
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
    setOutput(null);
    setError("");
  }
  async function save() {
    setError("");
    setOutput(null);
    try {
      const result = await job.run([file], "pdf", async ({ checkpoint }) => {
        const { fillForm } = await import("@/lib/pdf/fill-form");
        return fillForm(file, changes, checkpoint);
      });
      if (result)
        setOutput(
          new File(
            [new Uint8Array(result).buffer],
            file.name.replace(/\.pdf$/i, "") + "-filled.pdf",
            { type: "application/pdf" },
          ),
        );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "The filled PDF could not be saved.",
      );
    }
  }
  const editable =
    fields?.filter((field) => field.kind !== "unsupported" && !field.readOnly)
      .length ?? 0;
  return (
    <>
      <WorkspaceOptions>
        <section className="my-5 space-y-4 rounded-xl border border-zinc-200 bg-white p-4">
          <h2 className="text-lg font-bold">Fill existing form fields</h2>
          <p className="text-sm text-zinc-600">
            Edit the fields below, then save to update the preview. Fields
            remain editable in the downloaded PDF. Required fields are marked;
            you can save a partially filled form.
          </p>
          <p className="text-sm text-zinc-600">
            This version supports Western European text. Scanned forms, XFA
            forms, password fields, radio buttons, and list boxes are not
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
              This PDF has no fillable fields. Use Annotate and Sign PDF to
              place text on a flat or scanned form.
            </p>
          )}
          {fields && fields.length > 0 && !editable && (
            <p>This PDF has no supported editable fields.</p>
          )}
          <fieldset disabled={job.busy} className="min-w-0 space-y-4">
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
                  ) : (
                    <>
                      <label
                        htmlFor={id}
                        className="block text-sm font-semibold break-words"
                      >
                        {label}
                      </label>
                      {field.kind === "text" ? (
                        field.multiline ? (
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
                            type="text"
                            value={value as string}
                            maxLength={field.maxLength}
                            disabled={field.readOnly}
                            onChange={(e) => update(field, e.target.value)}
                          />
                        )
                      ) : field.editable && !field.multiple ? (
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
          <LocalJobControls job={job} onRetry={save} />
          {output && (
            <div className="space-y-3" role="status">
              <p>
                Your filled PDF is ready. Review the saved preview before
                downloading.
              </p>
              <Button
                type="button"
                onClick={() =>
                  createDownload(output, { filename: output.name })
                }
              >
                Download filled PDF
              </Button>
            </div>
          )}
        </section>
      </WorkspaceOptions>
      <PdfViewer file={output ?? file} />
    </>
  );
}
