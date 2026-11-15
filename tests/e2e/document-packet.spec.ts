import { test, expect } from "./local-test";
import { PDFDocument } from "pdf-lib";
import { readFile } from "node:fs/promises";
import { createPdfBytes } from "../fixtures/pdf";

test("builds and previews an ordered document packet", async ({ page }) => {
  await page.goto("/workspace#document-packet");
  await page.locator("input[type=file]").setInputFiles([
    {
      name: "first.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await createPdfBytes({ pageCount: 1 })),
    },
    {
      name: "second.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await createPdfBytes({ pageCount: 2 })),
    },
  ]);
  await page.getByLabel("Cover title", { exact: true }).fill("Review packet");
  await page.getByRole("button", { name: "Move second.pdf up" }).click();
  await expect(page.getByLabel("Section 1 title")).toHaveValue("second");
  await page.getByRole("button", { name: "Build packet", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your packet is ready" }),
  ).toBeVisible();
  await expect(page.getByLabel("Rendered PDF page 1")).toBeVisible();
  const downloadEvent = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download packet", exact: true })
    .click();
  const download = await downloadEvent;
  const pdf = await PDFDocument.load(await readFile((await download.path())!));
  expect(pdf.getPageCount()).toBe(5);
  expect(pdf.getTitle()).toBe("Review packet");
  await page.getByLabel("Cover title", { exact: true }).fill("Revised packet");
  await expect(
    page.getByRole("button", { name: "Download packet", exact: true }),
  ).toHaveCount(0);
});
