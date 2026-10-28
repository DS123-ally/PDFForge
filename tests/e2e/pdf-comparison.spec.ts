import { PDFDocument, StandardFonts } from "pdf-lib";

import { expect, test } from "./local-test";

async function comparisonPdf(lines: string[]) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const text of lines) {
    const page = pdf.addPage([320, 600]);
    if (text) page.drawText(text, { font, size: 16, x: 30, y: 550 });
  }
  return Buffer.from(await pdf.save());
}

test("compares PDF pages locally with text differences and synchronized navigation", async ({
  page,
}) => {
  await page.goto("/workspace#compare-pdf");
  const inputs = page.locator('input[type="file"]');
  await inputs.nth(0).setInputFiles({
    name: "original.pdf",
    mimeType: "application/pdf",
    buffer: await comparisonPdf(["Total 100", "", "Original final page"]),
  });
  await inputs.nth(1).setInputFiles({
    name: "revised.pdf",
    mimeType: "application/pdf",
    buffer: await comparisonPdf(["Total 200", ""]),
  });
  await page.getByRole("button", { name: "Compare PDFs", exact: true }).click();
  const result = page.getByRole("region", { name: "Text comparison results" });
  await expect(
    result.getByRole("heading", { name: "Page 1: Text changed", exact: true }),
  ).toBeVisible();
  await expect(result.locator("del")).toContainText("100");
  await expect(result.locator("ins")).toContainText("200");
  await expect(
    page.getByRole("checkbox", { name: "Synchronize scrolling" }),
  ).toBeChecked();
  await expect(
    page.getByLabel("Original rendered PDF page 1", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Revised rendered PDF page 1", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Original rendered PDF page 1", { exact: true }),
  ).toHaveAttribute("height", "600");
  await expect(
    page.getByLabel("Revised rendered PDF page 1", { exact: true }),
  ).toHaveAttribute("height", "600");
  await expect(
    page
      .getByRole("region", { name: "Original page preview", exact: true })
      .getByRole("status"),
  ).toHaveCount(0);
  await expect(
    page
      .getByRole("region", { name: "Revised page preview", exact: true })
      .getByRole("status"),
  ).toHaveCount(0);
  const originalPreview = page.getByLabel("Original scrollable preview", {
    exact: true,
  });
  const revisedPreview = page.getByLabel("Revised scrollable preview", {
    exact: true,
  });
  await originalPreview.evaluate((element) => {
    element.scrollTop = 90;
  });
  await expect
    .poll(() =>
      revisedPreview.evaluate((element) => Math.round(element.scrollTop)),
    )
    .toBe(90);
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(
    result.getByRole("heading", {
      name: "Page 2: Text not checked",
      exact: true,
    }),
  ).toBeVisible();
  await expect(result).toContainText("no text equality conclusion");
  await page
    .getByRole("combobox", { name: "Compare page", exact: true })
    .selectOption("3");
  await expect(
    result.getByRole("heading", { name: "Page 3: Removed page", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("No revised page 3.", { exact: true }),
  ).toBeVisible();
});

test("comparison remains within a phone viewport", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/tools/compare-pdf");
  await expect(
    page.getByRole("button", { name: "Compare PDFs", exact: true }),
  ).toBeDisabled();
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});
