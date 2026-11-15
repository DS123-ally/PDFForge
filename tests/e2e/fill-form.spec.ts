import { test, expect } from "./local-test";
import { PDFDocument } from "pdf-lib";
import { readFile } from "node:fs/promises";
import { createFillablePdf } from "../fixtures/fillable-pdf";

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
