import {
  PDFCheckBox,
  PDFDropdown,
  PDFHexString,
  PDFName,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  StandardFonts,
} from "pdf-lib";
import { loadPdf } from "./load-pdf";
import { savePdf } from "./save-pdf";
import { createFormFontResolver, type FormFontOptions } from "./form-font";

export type FormValue = string | boolean | string[];

function autoSizeAppearance(field: PDFTextField | PDFDropdown | PDFOptionList) {
  // An empty source field can inherit a huge fixed size. Refit edited answers
  // to each widget instead of clipping them, including widget-level overrides.
  for (const owner of [field.acroField, ...field.acroField.getWidgets()]) {
    const appearance = owner.getDefaultAppearance();
    if (appearance)
      owner.setDefaultAppearance(
        appearance.replace(/[-+]?(?:\d*\.?\d+)\s+Tf\b/g, "0 Tf"),
      );
  }
}
export type FormField = {
  name: string;
  readOnly: boolean;
  required: boolean;
} & (
  | {
      kind: "text";
      value: string;
      multiline: boolean;
      password: boolean;
      maxLength?: number;
    }
  | { kind: "radio"; value: string; options: string[] }
  | { kind: "checkbox"; value: boolean }
  | {
      kind: "dropdown" | "list";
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
    throw new Error("XFA_FORM");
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
    if (field instanceof PDFTextField)
      return {
        ...base,
        kind: "text",
        value: field.getText() ?? "",
        multiline: field.isMultiline(),
        password: field.isPassword(),
        maxLength: field.getMaxLength(),
      };
    if (field instanceof PDFCheckBox)
      return { ...base, kind: "checkbox", value: field.isChecked() };
    if (field instanceof PDFRadioGroup)
      return {
        ...base,
        kind: "radio",
        value: field.getSelected() ?? "",
        options: field.getOptions(),
      };
    if (field instanceof PDFDropdown || field instanceof PDFOptionList)
      return {
        ...base,
        kind: field instanceof PDFDropdown ? "dropdown" : "list",
        value: field.getSelected(),
        options: field.acroField.getOptions().map((option) => ({
          value: option.value.decodeText(),
          label: (option.display ?? option.value).decodeText(),
        })),
        editable: field instanceof PDFDropdown && field.isEditable(),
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
  fontOptions: FormFontOptions = {},
) {
  const { pdf, form } = await openForm(source);
  const resolveFont = createFormFontResolver(pdf, fontOptions);
  for (const [name, value] of changes) {
    await checkpoint();
    const field = form.getField(name);
    if (field.isReadOnly()) throw new Error('"' + name + '" is read-only.');
    if (field instanceof PDFTextField && typeof value === "string") {
      const max = field.getMaxLength();
      if (max !== undefined && value.length > max)
        throw new Error(
          '"' + name + '" allows at most ' + max + " characters.",
        );
      field.setText(value);
      autoSizeAppearance(field);
      if (field.isPassword()) {
        // Keep the actual value editable, but never draw it in the appearance.
        field.setText("*".repeat([...value].length));
        field.updateAppearances(await pdf.embedFont(StandardFonts.Helvetica));
        field.setText(value);
        form.markFieldAsClean(field.ref);
      } else {
        field.updateAppearances(await resolveFont(value));
      }
    } else if (field instanceof PDFCheckBox && typeof value === "boolean") {
      if (value) field.check();
      else field.uncheck();
      field.updateAppearances();
    } else if (field instanceof PDFRadioGroup && typeof value === "string") {
      if (value && !field.getOptions().includes(value))
        throw new Error('Choose an available option for "' + name + '".');
      if (value) field.select(value);
      else field.clear();
      field.updateAppearances();
    } else if (
      (field instanceof PDFDropdown || field instanceof PDFOptionList) &&
      Array.isArray(value)
    ) {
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
        !(field instanceof PDFDropdown && field.isEditable()) &&
        value.some(
          (entry) =>
            !options.some((option) => option.value.decodeText() === entry),
        )
      )
        throw new Error('Choose an available option for "' + name + '".');
      const font = await resolveFont(
        field instanceof PDFOptionList
          ? options
              .map((option) => (option.display ?? option.value).decodeText())
              .join(" ")
          : labels.join(" "),
      );
      if (value.length) field.select(labels);
      else field.clear();
      autoSizeAppearance(field);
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
