import { test, expect } from "./local-test";
import { PDFDocument } from "pdf-lib";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { createFillablePdf } from "../fixtures/fillable-pdf";

test("reads the public form guide and downloads a CSV batch in the workspace", async ({
  page,
}) => {
  await page.goto("/tools/fill-pdf-forms");
  await page
    .locator("summary")
    .filter({ hasText: "Can I fill multiple copies from a spreadsheet?" })
    .click();
  await expect(
    page.getByText(/Save the sheet as UTF-8 CSV with field names as headers/),
  ).toBeVisible();
  await page.goto("/workspace#fill-pdf-forms");
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "application.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await createFillablePdf()),
    });
  await page
    .getByText("Fill multiple copies from CSV", { exact: true })
    .click();
  await page
    .getByLabel("CSV answers")
    .setInputFiles({
      name: "answers.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("Full name,Consent\nAlice,false\nBob,true"),
    });
  await page.getByRole("button", { name: "Build filled PDFs" }).click();
  const event = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download 2 filled PDFs as ZIP" })
    .click();
  const download = await event;
  const zip = await JSZip.loadAsync(await readFile((await download.path())!));
  const second = (
    await PDFDocument.load(
      await zip.file("filled-002.pdf")!.async("uint8array"),
    )
  ).getForm();
  expect(second.getTextField("Full name").getText()).toBe("Bob");
  await page
    .getByLabel("CSV answers")
    .setInputFiles({
      name: "invalid.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("Missing\nBob"),
    });
  await expect(page.getByRole("button", { name: /as ZIP/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Build filled PDFs" }).click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "does not match an editable field" })
      .first(),
  ).toBeVisible();
});

test("fills a form locally, previews it, and downloads editable answers", async ({
  page,
}) => {
  await page.goto("/workspace#fill-pdf-forms");
  await page.locator("input[type=file]").setInputFiles({
    name: "application.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await createFillablePdf()),
  });
  await expect(page.getByLabel("Full name", { exact: true })).toHaveValue(
    "Original name",
  );
  await expect(
    page.getByLabel("Reference (read-only)", { exact: true }),
  ).toBeDisabled();
  await page.getByLabel("Full name", { exact: true }).fill("Test Applicant");
  await page
    .getByLabel("Notes", { exact: true })
    .fill("Review requested\nSecond line");
  await page.getByLabel("Consent", { exact: true }).uncheck();
  await page
    .getByLabel("Department", { exact: true })
    .selectOption({ label: "Engineering" });
  await page
    .getByRole("button", { name: "Save filled PDF", exact: true })
    .click();
  await expect(
    page.getByText("Your filled PDF is ready.", { exact: false }),
  ).toBeVisible();
  await expect(page.getByLabel("Rendered PDF page 1")).toBeVisible();
  const downloadEvent = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download filled PDF", exact: true })
    .click();
  const download = await downloadEvent;
  const form = (
    await PDFDocument.load(await readFile((await download.path())!))
  ).getForm();
  expect(form.getTextField("Full name").getText()).toBe("Test Applicant");
  expect(form.getTextField("Notes").getText()).toBe(
    "Review requested\nSecond line",
  );
  expect(form.getCheckBox("Consent").isChecked()).toBe(false);
  expect(form.getDropdown("Department").getSelected()).toEqual(["Engineering"]);
  expect(form.getFields()).toHaveLength(6);
  await page.getByLabel("Full name", { exact: true }).fill("Updated");
  await expect(
    page.getByRole("button", { name: "Download filled PDF", exact: true }),
  ).toHaveCount(0);
});
