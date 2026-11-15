import {
  PDFCheckBox,
  PDFDropdown,
  PDFHexString,
  PDFName,
  PDFTextField,
  StandardFonts,
} from "pdf-lib";
import { loadPdf } from "./load-pdf";
import { savePdf } from "./save-pdf";

export type FormValue = string | boolean | string[];
export type FormField = {
  name: string;
  readOnly: boolean;
  required: boolean;
} & (
  | { kind: "text"; value: string; multiline: boolean; maxLength?: number }
  | { kind: "checkbox"; value: boolean }
  | {
      kind: "dropdown";
      value: string[];
      options: { value: string; label: string }[];
      editable: boolean;
      multiple: boolean;
    }
  | { kind: "unsupported"; value: string }
);

async function openForm(source: Blob | ArrayBuffer | Uint8Array) {
  const pdf = await loadPdf(source);
  // getForm() deletes XFA data, so inspect the catalog before accessing it.
  if (pdf.catalog.AcroForm()?.has(PDFName.of("XFA")))
    throw new Error(
      "This PDF uses XFA forms, which this tool cannot fill. Use an AcroForm PDF instead.",
    );
  return { pdf, form: pdf.getForm() };
}

export async function readFormFields(
  source: Blob | ArrayBuffer | Uint8Array,
): Promise<FormField[]> {
  const { form } = await openForm(source);
  return form.getFields().map((field): FormField => {
    const base = {
      name: field.getName(),
      readOnly: field.isReadOnly(),
      required: field.isRequired(),
    };
    if (field instanceof PDFTextField && !field.isPassword())
      return {
        ...base,
        kind: "text",
        value: field.getText() ?? "",
        multiline: field.isMultiline(),
        maxLength: field.getMaxLength(),
      };
    if (field instanceof PDFCheckBox)
      return { ...base, kind: "checkbox", value: field.isChecked() };
    if (field instanceof PDFDropdown)
      return {
        ...base,
        kind: "dropdown",
        value: field.getSelected(),
        options: field.acroField.getOptions().map((option) => ({
          value: option.value.decodeText(),
          label: (option.display ?? option.value).decodeText(),
        })),
        editable: field.isEditable(),
        multiple: field.isMultiselect(),
      };
    return { ...base, kind: "unsupported", value: "" };
  });
}

/** Only changed fields are written; unrelated values and appearances are retained. */
export async function fillForm(
  source: Blob | ArrayBuffer | Uint8Array,
  changes: ReadonlyMap<string, FormValue>,
  checkpoint: () => Promise<void> = async () => {},
) {
  const { pdf, form } = await openForm(source);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  function checkText(value: string, name: string) {
    try {
      font.encodeText(value.replace(/[\r\n\t]/g, " "));
    } catch {
      throw new Error(
        '"' +
          name +
          '" contains characters this form filler cannot render. This version supports Western European text. Your original PDF has not been changed.',
      );
    }
  }
  for (const [name, value] of changes) {
    await checkpoint();
    const field = form.getField(name);
    if (field.isReadOnly()) throw new Error('"' + name + '" is read-only.');
    if (
      field instanceof PDFTextField &&
      !field.isPassword() &&
      typeof value === "string"
    ) {
      checkText(value, name);
      const max = field.getMaxLength();
      if (max !== undefined && value.length > max)
        throw new Error(
          '"' + name + '" allows at most ' + max + " characters.",
        );
      field.setText(value);
      field.updateAppearances(font);
    } else if (field instanceof PDFCheckBox && typeof value === "boolean") {
      if (value) field.check();
      else field.uncheck();
      field.updateAppearances();
    } else if (field instanceof PDFDropdown && Array.isArray(value)) {
      const options = field.acroField.getOptions();
      const labels = value.map((entry) => {
        const option = options.find(
          (option) => option.value.decodeText() === entry,
        );
        return option ? (option.display ?? option.value).decodeText() : entry;
      });
      if (!field.isMultiselect() && value.length > 1)
        throw new Error('"' + name + '" accepts only one selection.');
      if (
        !field.isEditable() &&
        value.some(
          (entry) =>
            !options.some((option) => option.value.decodeText() === entry),
        )
      )
        throw new Error('Choose an available option for "' + name + '".');
      labels.forEach((entry) => checkText(entry, name));
      if (value.length) field.select(labels);
      else field.clear();
      field.updateAppearances(font);
      // pdf-lib writes display labels into /V; PDFs require the export values.
      const exported = value.map((entry) => PDFHexString.fromText(entry));
      if (exported.length)
        field.acroField.dict.set(
          PDFName.of("V"),
          exported.length === 1 ? exported[0] : pdf.context.obj(exported),
        );
      if (exported.length > 1) {
        const indices = value.map((entry) =>
          options.findIndex((option) => option.value.decodeText() === entry),
        );
        if (indices.every((index) => index >= 0))
          field.acroField.dict.set(
            PDFName.of("I"),
            pdf.context.obj(indices.sort((a, b) => a - b)),
          );
        else field.acroField.dict.delete(PDFName.of("I"));
      }
    } else
      throw new Error(
        'The field "' + name + '" is not supported by this tool.',
      );
  }
  await checkpoint();
  return savePdf(pdf, false);
}
