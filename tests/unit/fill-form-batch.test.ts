import { beforeAll, expect, it, vi } from "vitest";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import { createFillablePdf } from "../fixtures/fillable-pdf";
import { readFormFields, type FormField } from "@/lib/pdf/fill-form";
import { fillFormBatch } from "@/lib/pdf/fill-form-batch";

let template: Blob;
let fields: FormField[];
const job = {
  signal: new AbortController().signal,
  report: vi.fn(),
  checkpoint: async () => {},
};
beforeAll(async () => {
  const bytes = await createFillablePdf();
  fields = await readFormFields(bytes);
  template = new Blob([new Uint8Array(bytes).buffer]);
});

it("creates independent editable copies in row order with quoted CSV and template defaults", async () => {
  const csv = new Blob([
    '\uFEFFFull name,Notes,Consent,Department\r\n"Lee, Jo","line 1\nline ""2""",false,Engineering\r\nSecond,,,\r\n',
  ]);
  const { count, archive } = await fillFormBatch(template, csv, fields, job);
  expect(count).toBe(2);
  const zip = await JSZip.loadAsync(archive);
  expect(Object.keys(zip.files)).toEqual(["filled-001.pdf", "filled-002.pdf"]);
  const form = async (name: string) =>
    (
      await PDFDocument.load(await zip.file(name)!.async("uint8array"))
    ).getForm();
  const first = await form("filled-001.pdf");
  expect(first.getTextField("Full name").getText()).toBe("Lee, Jo");
  expect(first.getTextField("Notes").getText()).toBe('line 1\nline "2"');
  expect(first.getCheckBox("Consent").isChecked()).toBe(false);
  expect(first.getDropdown("Department").getSelected()).toEqual([
    "Engineering",
  ]);
  const second = await form("filled-002.pdf");
  expect(second.getCheckBox("Consent").isChecked()).toBe(true);
  expect(second.getDropdown("Department").getSelected()).toEqual(["Sales"]);
  expect(second.getTextField("Reference").isReadOnly()).toBe(true);
});

it("does not offer a ZIP if cancelled at the packing stage", async () => {
  const controller = new AbortController();
  const cancelled = fillFormBatch(
    template,
    new Blob(["Consent\ntrue"]),
    fields,
    {
      ...job,
      signal: controller.signal,
      report: (done, total) => {
        if (done === total) controller.abort();
      },
    },
  );
  await expect(cancelled).rejects.toMatchObject({ name: "AbortError" });
});

it.each([
  ["Full name,Full name\na,b", /unique/i],
  ["Reference\n123", /editable field/],
  ["Full name\na,b", /record 2 has 2 cells/],
  ['Full name\n"unfinished', /quoting in record 2/],
  ["Consent\nperhaps", /record 2: use true or false/],
  ["Department\nSales\nTypo", /record 3: Choose an available option/],
  ["Full name\n" + "Name\n".repeat(101), /100 data records/],
])("rejects invalid batches: %s", async (csv, error) => {
  await expect(
    fillFormBatch(template, new Blob([csv]), fields, job),
  ).rejects.toThrow(error);
});
