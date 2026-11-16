import { readFile } from "node:fs/promises";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

import { createEncryptedPdfBytes } from "../fixtures/pdf";
import { expect, test } from "./local-test";

async function illustratedPdf(landscape = false) {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.HelveticaBold);
  const width = landscape ? 640 : 320;
  const height = landscape ? 360 : 420;
  const page = document.addPage([width, height]);
  const color = landscape ? rgb(0.1, 0.35, 0.85) : rgb(0.9, 0.15, 0.15);
  page.drawRectangle({ x: 0, y: height - 100, width, height: 100, color });
  page.drawText(landscape ? "PROJECT REPORT" : "INVOICE", {
    x: 24,
    y: height - 65,
    font,
    size: landscape ? 38 : 32,
    color: rgb(1, 1, 1),
  });
  for (let index = 0; index < 5; index += 1) {
    page.drawRectangle({
      x: 24,
      y: height - 150 - index * 30,
      width: width - 48,
      height: 12,
      color: rgb(0.9, 0.91, 0.93),
    });
  }
  if (!landscape) {
    const second = document.addPage([width, height]);
    second.drawRectangle({
      x: 0,
      y: 0,
      width,
      height,
      color: rgb(0.1, 0.8, 0.1),
    });
  }
  return Buffer.from(await document.save());
}

test("upload previews show each first page and follow the files when reordered", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto("/workspace#merge-pdf");
  await expect(
    page.getByRole("button", { name: "Find a tool", exact: true }),
  ).toBeEnabled();
  await page.locator("input[type=file]").setInputFiles([
    {
      name: "Invoice.pdf",
      mimeType: "application/pdf",
      buffer: await illustratedPdf(),
    },
    {
      name: "Report.pdf",
      mimeType: "application/pdf",
      buffer: await illustratedPdf(true),
    },
  ]);
  await expect(page.getByText("2 files ready", { exact: true })).toBeVisible();
  const invoice = page.getByRole("listitem").filter({ hasText: "Invoice.pdf" });
  const report = page.getByRole("listitem").filter({ hasText: "Report.pdf" });
  await invoice.scrollIntoViewIfNeeded();
  await expect(
    invoice.getByRole("img", {
      name: "First page of Invoice.pdf",
      exact: true,
    }),
  ).toBeVisible();
  await report.scrollIntoViewIfNeeded();
  await expect(
    report.getByRole("img", { name: "First page of Report.pdf", exact: true }),
  ).toBeVisible();
  const invoicePixel = await invoice
    .locator("canvas")
    .evaluate((canvas: HTMLCanvasElement) => {
      return [
        ...canvas
          .getContext("2d")!
          .getImageData(
            Math.floor(canvas.width * 0.9),
            Math.floor(canvas.height * 0.06),
            1,
            1,
          ).data,
      ];
    });
  const reportPixel = await report
    .locator("canvas")
    .evaluate((canvas: HTMLCanvasElement) => {
      return [
        ...canvas
          .getContext("2d")!
          .getImageData(
            Math.floor(canvas.width * 0.9),
            Math.floor(canvas.height * 0.06),
            1,
            1,
          ).data,
      ];
    });
  expect(invoicePixel[0]).toBeGreaterThan(180);
  expect(invoicePixel[1]).toBeLessThan(100);
  expect(reportPixel[2]).toBeGreaterThan(180);
  expect(reportPixel[0]).toBeLessThan(100);
  const dimensions = await report
    .locator("canvas")
    .evaluate((canvas: HTMLCanvasElement) => ({
      width: canvas.width,
      height: canvas.height,
    }));
  expect(dimensions.width / dimensions.height).toBeCloseTo(640 / 360, 1);
  expect(dimensions.width).toBeLessThanOrEqual(128);
  expect(dimensions.height).toBeLessThanOrEqual(168);

  await page
    .getByRole("button", { name: "Move Invoice.pdf down", exact: true })
    .click();
  const rows = page
    .getByRole("listitem")
    .filter({ hasText: /Invoice.pdf|Report.pdf/ });
  await expect(rows.nth(0)).toContainText("Report.pdf");
  await expect(rows.nth(1)).toContainText("Invoice.pdf");
  await expect(
    invoice.getByRole("img", {
      name: "First page of Invoice.pdf",
      exact: true,
    }),
  ).toBeVisible();
  await invoice
    .locator("..")
    .screenshot({ path: testInfo.outputPath("pdf-thumbnails-desktop.png") });
  await page.setViewportSize({ width: 390, height: 900 });
  await invoice.scrollIntoViewIfNeeded();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await invoice
    .locator("..")
    .screenshot({ path: testInfo.outputPath("pdf-thumbnails-mobile.png") });
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.getByRole("button", { name: "Merge PDFs", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your merged PDF is ready" }),
  ).toBeVisible();
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download merged PDF", exact: true })
    .click();
  const download = await downloading;
  const result = await PDFDocument.load(
    await readFile((await download.path())!),
  );
  expect(result.getPageCount()).toBe(3);
  expect(result.getPage(0).getWidth()).toBe(640);
  await page
    .getByRole("button", { name: "Remove Invoice.pdf", exact: true })
    .click();
  await expect(
    page.getByRole("img", { name: "First page of Invoice.pdf", exact: true }),
  ).toHaveCount(0);
});

test("password-protected uploads show a lock fallback and remain removable", async ({
  page,
}) => {
  await page.goto("/workspace#unlock-pdf");
  await expect(
    page.getByRole("button", { name: "Find a tool", exact: true }),
  ).toBeEnabled();
  await page.locator("input[type=file]").setInputFiles({
    name: "Locked.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await createEncryptedPdfBytes()),
  });
  await expect(page.getByText("1 file ready", { exact: true })).toBeVisible();
  const row = page.getByRole("listitem").filter({ hasText: "Locked.pdf" });
  await expect(
    row.getByRole("img", {
      name: "Password-protected document: Locked.pdf",
      exact: true,
    }),
  ).toBeVisible();
  await expect(row.locator("canvas")).toHaveCount(0);
  await row
    .getByRole("button", { name: "Remove Locked.pdf", exact: true })
    .click();
  await expect(row).toHaveCount(0);
});
