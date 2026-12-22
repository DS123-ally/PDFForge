import { PDFDocument, PDFName, PDFString } from "pdf-lib";
import { expect, test } from "./local-test";

test("reviews an untagged PDF and downloads findings locally", async ({
  page,
}) => {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Accessibility sample");
  pdf.catalog.set(PDFName.of("Lang"), PDFString.of("en"));
  pdf.addPage().drawText("Sample selectable content");
  pdf.addPage();
  await page.goto("/workspace#pdf-accessibility-checker");
  await page
    .getByRole("heading", { level: 1, name: "PDF Accessibility Checker" })
    .waitFor();
  await expect(async () => {
    await page
      .locator('input[type="file"]')
      .first()
      .setInputFiles({
        name: "accessibility-sample.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from(await pdf.save()),
      });
    await expect(
      page.getByRole("button", { name: "Check accessibility", exact: true }),
    ).toBeEnabled({ timeout: 5000 });
  }).toPass({ timeout: 30000 });
  await page
    .getByRole("button", { name: "Check accessibility", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Accessibility review" }),
  ).toBeVisible();
  await expect(
    page.getByText("Title metadata found.", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText("Default language found.", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText("No readable structure tags found", { exact: false }),
  ).toBeVisible();
  await page.getByLabel("Review page").selectOption("2");
  await expect(
    page.getByText("No selectable text found.", { exact: false }),
  ).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download review (JSON)", exact: true })
    .click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("accessibility-review.json");
});
