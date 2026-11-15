import { PDFDocument, PDFHexString, PDFName, StandardFonts } from "pdf-lib";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { expect, it } from "vitest";
import { fillForm, readFormFields, type FormValue } from "@/lib/pdf/fill-form";
import { createFillablePdf } from "../fixtures/fillable-pdf";

it("saves dropdown export values while drawing their display labels and filled text", async () => {
  const pdf = await PDFDocument.load(await createFillablePdf());
  const dropdown = pdf.getForm().getDropdown("Department");
  dropdown.acroField.setOptions([
    {
      value: PDFHexString.fromText("S"),
      display: PDFHexString.fromText("Sales"),
    },
    {
      value: PDFHexString.fromText("E"),
      display: PDFHexString.fromText("Engineering"),
    },
  ]);
  dropdown.select("Sales");
  // Set the standards-compliant export value after generating an appearance.
  dropdown.updateAppearances(await pdf.embedFont(StandardFonts.Helvetica));
  dropdown.acroField.dict.set(PDFName.of("V"), PDFHexString.fromText("S"));
  const source = await pdf.save({ updateFieldAppearances: false });
  expect(
    (await readFormFields(source)).find((field) => field.name === "Department"),
  ).toMatchObject({
    value: ["S"],
    options: [
      { value: "S", label: "Sales" },
      { value: "E", label: "Engineering" },
    ],
  });
  const bytes = await fillForm(
    source,
    new Map<string, FormValue>([
      ["Department", ["E"]],
      ["Full name", "Visible Answer"],
    ]),
  );
  const result = (await PDFDocument.load(bytes)).getForm();
  expect(result.getDropdown("Department").getSelected()).toEqual(["E"]);
  expect(result.getDropdown("Department").isEditable()).toBe(false);
  const task = getDocument({ data: new Uint8Array(bytes) });
  try {
    const document = await task.promise;
    const page = await document.getPage(1);
    const operations = await page.getOperatorList();
    const text = operations.fnArray
      .flatMap((fn, index) =>
        fn === OPS.showText
          ? operations.argsArray[index][0].map(
              (glyph: { unicode?: string }) => glyph.unicode ?? "",
            )
          : [],
      )
      .join("");
    expect(text).toContain("Engineering");
    expect(text).toContain("Visible Answer");
  } finally {
    await task.destroy();
  }
});
