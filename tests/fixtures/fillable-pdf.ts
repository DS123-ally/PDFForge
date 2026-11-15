import { PDFDocument } from "pdf-lib";
export async function createFillablePdf() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage();
  const form = pdf.getForm();
  const name = form.createTextField("Full name");
  name.setText("Original name");
  name.setMaxLength(40);
  name.addToPage(page, { x: 30, y: 700, width: 250, height: 30 });
  const notes = form.createTextField("Notes");
  notes.enableMultiline();
  notes.addToPage(page, { x: 30, y: 600, width: 250, height: 70 });
  const check = form.createCheckBox("Consent");
  check.check();
  check.addToPage(page, { x: 30, y: 550, width: 20, height: 20 });
  const dropdown = form.createDropdown("Department");
  dropdown.addOptions(["Sales", "Engineering"]);
  dropdown.select("Sales");
  dropdown.addToPage(page, { x: 30, y: 500, width: 250, height: 30 });
  const fixed = form.createTextField("Reference");
  fixed.setText("REF-123");
  fixed.enableReadOnly();
  fixed.addToPage(page, { x: 30, y: 450, width: 250, height: 30 });
  const radio = form.createRadioGroup("Priority");
  radio.addOptionToPage("Normal", page, {
    x: 30,
    y: 400,
    width: 20,
    height: 20,
  });
  radio.select("Normal");
  return pdf.save();
}
