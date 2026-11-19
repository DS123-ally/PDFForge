import JSZip from "jszip";
import { csvRecords } from "@/lib/files/parse-csv";
import { assertOutputBudget } from "@/lib/performance/resource-limits";
import { throwIfAborted } from "@/lib/performance/job-queue";
import type { OperationContext } from "@/hooks/use-local-operation";
import { fillForm, type FormField, type FormValue } from "./fill-form";
import type { FormFontOptions } from "./form-font";

export async function fillFormBatch(
  pdf: Blob,
  csv: Blob,
  fields: FormField[],
  job: OperationContext,
  fonts: FormFontOptions = {},
) {
  if (csv.size > 1024 * 1024)
    throw new Error("Choose a CSV no larger than 1 MB.");
  const data = await csv.arrayBuffer();
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    throw new Error("Save the CSV with UTF-8 encoding and choose it again.");
  }
  const rows = csvRecords(text);
  const headers = rows.next().value;
  if (
    !headers ||
    !headers.length ||
    headers.some((h) => !h) ||
    new Set(headers).size !== headers.length
  )
    throw new Error("Use a unique PDF field name for every CSV column header.");
  const columns = headers.map((name) => {
    const field = fields.find((f) => f.name === name);
    if (!field || field.readOnly || field.kind === "unsupported")
      throw new Error(`CSV column “${name}” does not match an editable field.`);
    return field;
  });
  const records: { changes: Map<string, FormValue>; record: number }[] = [];
  let record = 1;
  for (const row of rows) {
    record++;
    if (row.length === 1 && !row[0]) continue;
    if (records.length === 100)
      throw new Error("Choose a CSV with 1 to 100 data records.");
    if (row.length !== columns.length)
      throw new Error(
        `CSV record ${record} has ${row.length} cells; expected ${columns.length}.`,
      );
    const changes = new Map<string, FormValue>();
    row.forEach((cell, i) => {
      if (cell === "") return;
      const field = columns[i];
      if (field.kind === "checkbox") {
        const token = cell.trim().toLowerCase();
        if (!["true", "yes", "1", "false", "no", "0"].includes(token))
          throw new Error(
            `CSV record ${record}: use true or false for “${field.name}”.`,
          );
        changes.set(field.name, ["true", "yes", "1"].includes(token));
      } else if (field.kind === "dropdown" || field.kind === "list") {
        const option =
          field.options.find((o) => o.value === cell) ??
          field.options.find((o) => o.label === cell);
        changes.set(field.name, [option?.value ?? cell]);
      } else changes.set(field.name, cell);
    });
    records.push({ changes, record });
  }
  if (!records.length)
    throw new Error("Choose a CSV with 1 to 100 data records.");
  const source = await pdf.arrayBuffer();
  const zip = new JSZip();
  let totalBytes = 0;
  for (const [i, { changes, record }] of records.entries()) {
    await job.checkpoint();
    job.report(i, records.length, `Filling copy ${i + 1} of ${records.length}`);
    let bytes: Uint8Array;
    try {
      bytes = await fillForm(source, changes, job.checkpoint, fonts);
    } catch (err) {
      throwIfAborted(job.signal);
      throw new Error(
        `CSV record ${record}: ${err instanceof Error ? err.message : "Could not fill the form."}`,
      );
    }
    totalBytes += bytes.byteLength;
    assertOutputBudget(totalBytes);
    zip.file(`filled-${String(i + 1).padStart(3, "0")}.pdf`, bytes);
  }
  await job.checkpoint();
  job.report(records.length, records.length, "Packing filled PDFs");
  throwIfAborted(job.signal);
  const archive = await zip.generateAsync({
    type: "arraybuffer",
    compression: "STORE",
  });
  throwIfAborted(job.signal);
  assertOutputBudget(archive.byteLength);
  return { archive, count: records.length };
}
