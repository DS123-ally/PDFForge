import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { expect, it } from "vitest";
import { fillForm, readFormFields, type FormValue } from "@/lib/pdf/fill-form";
import { createAdvancedForm, createXfaForm } from "../fixtures/advanced-form";
const loadFont = async (name: string) =>
  new Uint8Array(await readFile("public/form-fonts/" + name + ".ttf"));

it("persists multilingual fields, radio choices, list selections, and masked passwords", async () => {
  const source = await createAdvancedForm();
  const fields = await readFormFields(source);
  expect(fields.find((field) => field.name === "Access code")).toMatchObject({
    kind: "text",
    password: true,
  });
  expect(fields.find((field) => field.name === "Languages")).toMatchObject({
    kind: "list",
    multiple: true,
  });
  const bytes = await fillForm(
    source,
    new Map<string, FormValue>([
      ["Full name", "नमस्ते दुनिया"],
      ["Notes", "Καλημέρα Привет"],
      ["Priority", "Urgent"],
      ["Languages", ["Hindi", "Greek"]],
      ["Access code", "Secret123"],
    ]),
    undefined,
    { loadFont },
  );
  const form = (await PDFDocument.load(bytes)).getForm();
  expect(form.getTextField("Full name").getText()).toBe("नमस्ते दुनिया");
  expect(form.getTextField("Notes").getText()).toBe("Καλημέρα Привет");
  const notesSize = /([\d.]+)\s+Tf/.exec(
    form.getTextField("Notes").acroField.getDefaultAppearance() ?? "",
  );
  expect(Number(notesSize?.[1])).toBeLessThan(40);
  expect(form.getRadioGroup("Priority").getSelected()).toBe("Urgent");
  expect(form.getOptionList("Languages").getSelected()).toEqual([
    "Hindi",
    "Greek",
  ]);
  expect(form.getTextField("Access code").getText()).toBe("Secret123");
  expect(form.getTextField("Access code").isPassword()).toBe(true);
  const task = getDocument({ data: new Uint8Array(bytes) });
  try {
    const pdf = await task.promise,
      page = await pdf.getPage(1);
    const ops = await page.getOperatorList();
    const visible = ops.fnArray
      .flatMap((fn, i) =>
        fn === OPS.showText
          ? ops.argsArray[i][0].map(
              (glyph: { unicode?: string }) => glyph.unicode ?? "",
            )
          : [],
      )
      .join("");
    expect(visible).not.toContain("Secret123");
    expect(visible).toContain("*********");
  } finally {
    await task.destroy();
  }
  const cleared = (
    await PDFDocument.load(
      await fillForm(
        bytes,
        new Map<string, FormValue>([
          ["Priority", ""],
          ["Languages", []],
          ["Access code", ""],
        ]),
      ),
    )
  ).getForm();
  expect(cleared.getRadioGroup("Priority").getSelected()).toBeUndefined();
  expect(cleared.getOptionList("Languages").getSelected()).toEqual([]);
});

it("reports missing glyphs and accepts a supplied font locally", async () => {
  const source = await createAdvancedForm();
  await expect(
    fillForm(source, new Map([["Full name", "你好"]]), undefined, { loadFont }),
  ).rejects.toThrow("font");
  const bytes = await fillForm(
    source,
    new Map([["Full name", "Привет"]]),
    undefined,
    { customFont: await loadFont("NotoSans-Regular") },
  );
  expect(
    (await PDFDocument.load(bytes))
      .getForm()
      .getTextField("Full name")
      .getText(),
  ).toBe("Привет");
});

it("recognizes the generated XFA template without deleting its packets", async () => {
  const task = getDocument({ data: await createXfaForm(), enableXfa: true });
  try {
    const pdf = await task.promise;
    expect(pdf.isPureXfa).toBe(true);
    expect(await (await pdf.getPage(1)).getXfa()).toBeTruthy();
  } finally {
    await task.destroy();
  }
});
