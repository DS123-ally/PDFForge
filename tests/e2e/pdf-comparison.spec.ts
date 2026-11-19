import { PDFDocument, StandardFonts } from "pdf-lib";

import { expect, test } from "./local-test";

async function comparisonPdf(lines: string[], heights: number[] = []) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const [index, text] of lines.entries()) {
    const page = pdf.addPage([320, heights[index] ?? 600]);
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
    result.getByRole("heading", {
      name: "Original page 3: Removed page",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByText("No corresponding revised page.", { exact: true }),
  ).toBeVisible();
});

test("keeps both previews and the text diff aligned across a middle insertion and a deletion", async ({
  page,
}) => {
  await page.goto("/workspace#compare-pdf");
  const inputs = page.locator('input[type="file"]');
  await inputs.nth(0).setInputFiles({
    name: "original.pdf",
    mimeType: "application/pdf",
    buffer: await comparisonPdf(
      [
        "Overview",
        "Shipping instructions",
        "Payment is due within 30 days",
        "Retired section",
        "Index",
      ],
      [600, 620, 640, 660, 680],
    ),
  });
  await inputs.nth(1).setInputFiles({
    name: "revised.pdf",
    mimeType: "application/pdf",
    buffer: await comparisonPdf(
      [
        "Overview",
        "Revision notice",
        "Shipping instructions",
        "Payment is due within 45 days",
        "Index",
      ],
      [600, 580, 620, 640, 680],
    ),
  });
  await page.getByRole("button", { name: "Compare PDFs", exact: true }).click();
  const result = page.getByRole("region", { name: "Text comparison results" });
  const picker = page.getByRole("combobox", { name: "Compare page" });
  await expect(result).toContainText(
    "1 added · 1 removed · 1 with changed text · 3 with unchanged text",
  );
  await expect(picker.getByRole("option")).toHaveCount(6);

  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(
    result.getByRole("heading", { name: "Revised page 2: Added page" }),
  ).toBeVisible();
  await expect(
    page.getByText("No corresponding original page.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Original page preview", { exact: true }).locator("canvas"),
  ).toHaveCount(0);
  await expect(page.getByLabel("Revised rendered PDF page 2")).toHaveAttribute(
    "height",
    "580",
  );
  await expect(result.locator("ins")).toHaveText("Revision notice");

  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(
    result.getByRole("heading", {
      name: "Original page 2 · Revised page 3: Text unchanged",
    }),
  ).toBeVisible();
  await expect(page.getByLabel("Original rendered PDF page 2")).toHaveAttribute(
    "height",
    "620",
  );
  await expect(page.getByLabel("Revised rendered PDF page 3")).toHaveAttribute(
    "height",
    "620",
  );

  await picker.selectOption({
    label: "Original page 3 · Revised page 4 — Text changed",
  });
  await expect(result.locator("del")).toContainText("30");
  await expect(result.locator("ins")).toContainText("45");
  await picker.selectOption({ label: "Original page 4 — Removed page" });
  await expect(
    page.getByText("No corresponding revised page.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Revised page preview", { exact: true }).locator("canvas"),
  ).toHaveCount(0);
  await expect(result.locator("del")).toHaveText("Retired section");
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(
    result.getByRole("heading", { name: "Page 5: Text unchanged" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Next page", exact: true }),
  ).toBeDisabled();

  await inputs.nth(1).setInputFiles({
    name: "replacement.pdf",
    mimeType: "application/pdf",
    buffer: await comparisonPdf(["Replacement"]),
  });
  await expect(result).toHaveCount(0);
  await expect(picker).toHaveValue("1");
  await expect(page.getByLabel("Revised rendered PDF page 1")).toHaveAttribute(
    "height",
    "600",
  );
});

test("shows an inserted cover separately from renumbered page labels", async ({
  page,
}) => {
  await page.goto("/workspace#compare-pdf");
  const inputs = page.locator('input[type="file"]');
  await inputs
    .nth(0)
    .setInputFiles({
      name: "before.pdf",
      mimeType: "application/pdf",
      buffer: await comparisonPdf(["Shipping Page 1", "Billing Page 2"]),
    });
  await inputs
    .nth(1)
    .setInputFiles({
      name: "after.pdf",
      mimeType: "application/pdf",
      buffer: await comparisonPdf([
        "Notice Page 1",
        "Shipping Page 2",
        "Billing Page 3",
      ]),
    });
  await page.getByRole("button", { name: "Compare PDFs", exact: true }).click();
  const result = page.getByRole("region", { name: "Text comparison results" });
  await expect(
    result.getByRole("heading", { name: "Revised page 1: Added page" }),
  ).toBeVisible();
  await expect(result).toContainText(
    "Only the page label changed in the extracted text on 2 pages.",
  );
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(
    result.getByRole("heading", {
      name: "Original page 1 · Revised page 2: Page label changed",
    }),
  ).toBeVisible();
  await expect(result.locator("del")).toHaveText("1");
  await expect(result.locator("ins")).toHaveText("2");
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
