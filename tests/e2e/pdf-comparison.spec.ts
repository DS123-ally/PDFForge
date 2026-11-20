import { PDFDocument, StandardFonts } from "pdf-lib";

import { expect, test } from "./local-test";

test("aligns an inserted scanned cover and lets the reader correct a repeated form", async ({
  page,
}) => {
  await page.goto("/tools/compare-pdf");
  const images = await page.evaluate(() => {
    return ["Cover", "Invoice", "Daily log", "Signatures"].map((title, i) => {
      const canvas = document.createElement("canvas");
      canvas.width = 360;
      canvas.height = 480;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#faf8ef";
      ctx.fillRect(0, 0, 360, 480);
      ctx.fillStyle = "#222";
      ctx.font = "bold 22px sans-serif";
      ctx.fillText(title, 22, 36);
      const top = 70 + i * 75;
      ctx.fillRect(24, top, 284 - i * 28, 12);
      for (let line = 0; line < 6; line++)
        ctx.fillRect(24 + i * 18, top + 24 + line * 11, 200 - 9 * line, 2);
      return canvas.toDataURL("image/png").split(",")[1];
    });
  });
  async function scannedPdf(order: number[]) {
    const pdf = await PDFDocument.create();
    for (const idx of order) {
      const image = await pdf.embedPng(Buffer.from(images[idx], "base64"));
      pdf
        .addPage([360, 480])
        .drawImage(image, { x: 0, y: 0, width: 360, height: 480 });
    }
    return Buffer.from(await pdf.save());
  }
  const inputs = page.locator('input[type="file"]');
  await inputs
    .nth(0)
    .setInputFiles({
      name: "original-scans.pdf",
      mimeType: "application/pdf",
      buffer: await scannedPdf([1, 2, 2, 3]),
    });
  await inputs
    .nth(1)
    .setInputFiles({
      name: "revised-scans.pdf",
      mimeType: "application/pdf",
      buffer: await scannedPdf([0, 1, 2, 2, 2, 3]),
    });
  await page.getByRole("button", { name: "Compare PDFs", exact: true }).click();
  const results = page.getByRole("region", { name: "Text comparison results" });
  const rows = page.getByRole("combobox", {
    name: "Compare page",
    exact: true,
  });
  await expect(
    results.getByRole("heading", { name: "Revised page 1: Added page" }),
  ).toBeVisible();
  await expect(results).toContainText(
    "2 added · 0 removed · 0 with changed text · 0 with unchanged text · 4 not checked",
  );
  await rows.selectOption("2");
  await expect(results).toContainText(
    "Suggested match based on similar page thumbnails",
  );
  await expect(
    page.getByLabel("Revised rendered PDF page 2", { exact: true }),
  ).toBeVisible();
  await expect(rows.locator('option[value="3"]')).toContainText("Review match");
  await rows.selectOption("3");
  await expect(results).toContainText("Uncertain thumbnail match");
  await results
    .getByRole("combobox", { name: /Match original page 2 to/ })
    .selectOption("4");
  await results.getByRole("button", { name: "Apply page match" }).click();
  await expect(
    results.getByRole("heading", {
      name: "Original page 2 · Revised page 4: Text not checked",
    }),
  ).toBeVisible();
  await expect(results).toContainText("Page pairing set by you");
  await expect(
    page.getByLabel("Original rendered PDF page 2", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Revised rendered PDF page 4", { exact: true }),
  ).toBeVisible();
  await expect(
    rows.getByRole("option", { name: /Revised page 3 — Added page/ }),
  ).toHaveCount(1);
  await results
    .getByRole("combobox", { name: /Match original page 2 to/ })
    .selectOption("");
  await results.getByRole("button", { name: "Apply page match" }).click();
  await expect(
    results.getByRole("heading", { name: "Original page 2: Removed page" }),
  ).toBeVisible();
  await expect(results).toContainText(
    "3 added · 1 removed · 0 with changed text · 0 with unchanged text · 3 not checked",
  );
  await expect(
    page.getByText("No corresponding revised page.", { exact: true }),
  ).toBeVisible();
  await results.getByRole("button", { name: "Reset page matches" }).click();
  await expect(results).toContainText(
    "Original page 2 · Revised page 3: Text not checked",
  );
  await expect(results).toContainText("Uncertain thumbnail match");
});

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
