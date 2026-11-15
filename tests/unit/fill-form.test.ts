import { PDFDocument, PDFName } from "pdf-lib";
import { expect, it } from "vitest";
import { fillForm, readFormFields, type FormValue } from "@/lib/pdf/fill-form";
import { createFillablePdf } from "../fixtures/fillable-pdf";

it("reads existing values, read-only flags, and unsupported fields", async () => {
  const fields = await readFormFields(await createFillablePdf());
  expect(fields.find((field) => field.name === "Full name")).toMatchObject({
    kind: "text",
    value: "Original name",
    maxLength: 40,
  });
  expect(fields.find((field) => field.name === "Consent")).toMatchObject({
    kind: "checkbox",
    value: true,
  });
  expect(fields.find((field) => field.name === "Department")).toMatchObject({
    kind: "dropdown",
    value: ["Sales"],
    options: [
      { value: "Sales", label: "Sales" },
      { value: "Engineering", label: "Engineering" },
    ],
  });
  expect(fields.find((field) => field.name === "Reference")).toMatchObject({
    readOnly: true,
  });
  expect(fields.find((field) => field.name === "Priority")).toMatchObject({
    kind: "unsupported",
  });
});

it("persists text, multiline answers, unchecked boxes, and selections without flattening", async () => {
  const changes = new Map<string, FormValue>([
    ["Full name", "Renée Example"],
    ["Notes", "First line\nSecond line"],
    ["Consent", false],
    ["Department", ["Engineering"]],
  ]);
  const bytes = await fillForm(await createFillablePdf(), changes);
  const form = (await PDFDocument.load(bytes)).getForm();
  expect(form.getTextField("Full name").getText()).toBe("Renée Example");
  expect(form.getTextField("Notes").getText()).toBe("First line\nSecond line");
  expect(form.getCheckBox("Consent").isChecked()).toBe(false);
  expect(form.getDropdown("Department").getSelected()).toEqual(["Engineering"]);
  expect(form.getTextField("Reference").getText()).toBe("REF-123");
  expect(form.getRadioGroup("Priority").getSelected()).toBe("Normal");
  expect(
    form.getTextField("Full name").acroField.getWidgets()[0].getAppearances()
      ?.normal,
  ).toBeTruthy();
  const cleared = (
    await PDFDocument.load(
      await fillForm(
        bytes,
        new Map<string, FormValue>([
          ["Full name", ""],
          ["Department", []],
          ["Consent", true],
        ]),
      ),
    )
  ).getForm();
  expect(cleared.getTextField("Full name").getText() ?? "").toBe("");
  expect(cleared.getDropdown("Department").getSelected()).toEqual([]);
  expect(cleared.getCheckBox("Consent").isChecked()).toBe(true);
});

it("rejects unsupported text, invalid selections, read-only changes, and oversized values", async () => {
  const bytes = await createFillablePdf();
  for (const [name, value, error] of [
    ["Full name", "你好", "cannot render"],
    ["Full name", "a".repeat(41), "at most"],
    ["Reference", "changed", "read-only"],
    ["Department", ["Missing"], "available option"],
    ["Department", ["Sales", "Engineering"], "only one"],
    ["Priority", "Normal", "not supported"],
  ] as [string, FormValue, string][]) {
    await expect(fillForm(bytes, new Map([[name, value]]))).rejects.toThrow(
      error,
    );
  }
});

it("handles a flat document and rejects XFA without removing it", async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage();
  expect(await readFormFields(await pdf.save())).toEqual([]);
  pdf.getForm().acroForm.dict.set(PDFName.of("XFA"), pdf.context.obj([]));
  const bytes = await pdf.save({ updateFieldAppearances: false });
  await expect(readFormFields(bytes)).rejects.toThrow("XFA");
  await expect(fillForm(bytes, new Map())).rejects.toThrow("XFA");
});

it("preserves untouched Unicode fields and supports editable and multiple dropdowns", async () => {
  const pdf = await PDFDocument.load(await createFillablePdf());
  const form = pdf.getForm();
  form.getTextField("Full name").setText("你好");
  const custom = form.createDropdown("Custom");
  custom.addOptions(["Standard"]);
  custom.enableEditing();
  custom.addToPage(pdf.getPage(0), { x: 300, y: 700, width: 200, height: 30 });
  const multi = form.createDropdown("Multiple");
  multi.addOptions(["One", "Two", "Three"]);
  multi.enableMultiselect();
  multi.addToPage(pdf.getPage(0), { x: 300, y: 650, width: 200, height: 30 });
  const bytes = await pdf.save({ updateFieldAppearances: false });
  const saved = await fillForm(
    bytes,
    new Map<string, FormValue>([
      ["Custom", ["Custom entry"]],
      ["Multiple", ["One", "Three"]],
    ]),
  );
  const result = (await PDFDocument.load(saved)).getForm();
  expect(result.getTextField("Full name").getText()).toBe("你好");
  expect(result.getDropdown("Custom").getSelected()).toEqual(["Custom entry"]);
  expect(result.getDropdown("Multiple").getSelected()).toEqual([
    "One",
    "Three",
  ]);
  expect(result.getDropdown("Multiple").isMultiselect()).toBe(true);
});
