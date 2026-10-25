import { expect, test, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";

import { createTextPdfBytes } from "../fixtures/pdf";

test("scans a PDF and writes a sanitized local copy", async ({ page }) => {
  test.setTimeout(60_000);
  const leakedRequests: string[] = [];
  const sourcePdf = await createTextPdfBytes("Visible invoice");

  page.on("request", (request) => {
    const body = request.postData() ?? "";

    if (request.method() === "POST" || body.includes("%PDF")) {
      leakedRequests.push(`${request.method()} ${request.url()}`);
    }
  });

  await page.goto("/workspace#privacy-inspector");
  await addPdfFile(page, "leaky.pdf", sourcePdf);
  await expect(page.getByText("1 file ready")).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole("button", { name: "Scan PDF" }).first().click();
  await expect(page.getByRole("heading", { name: "Scan report" })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText("Standard metadata")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Document inspection" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Selectable text" }),
  ).toBeVisible();
  await expect(
    page.getByText("1 of 1 pages have selectable text.", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Cryptographic signature verification is not available in this inspector.",
    ),
  ).toBeVisible();
  await expect(
    page.getByText(/does not prove the file is empty/i),
  ).toBeVisible();

  await page.getByRole("button", { name: "Sanitize PDF" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Your sanitized PDF is ready" }),
  ).toBeVisible();

  const download = await downloadBytes(page, "Download PDF");
  const output = await PDFDocument.load(download.bytes);

  expect(download.filename).toBe("leaky-sanitized.pdf");
  expect(output.getTitle()).toBe("");
  expect(output.getAuthor()).toBe("");
  expect(leakedRequests).toEqual([]);

  await page.getByRole("button", { name: "Process Another File" }).click();
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let pageNumber = 1; pageNumber < 26; pageNumber += 1) {
    pdf.addPage([200, 200]);
  }
  pdf.addPage([200, 200]).drawText("Last page text", {
    font,
    size: 12,
    x: 20,
    y: 150,
  });
  await addPdfFile(page, "long.pdf", await pdf.save());
  await expect(page.getByText("1 file ready")).toBeVisible();
  await page.getByRole("button", { name: "Scan PDF" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Scan report" }),
  ).toBeVisible();
  await expect(
    page.getByText("1 of 26 pages have selectable text.", { exact: false }),
  ).toBeVisible();
});

async function addPdfFile(page: Page, name: string, bytes: Uint8Array) {
  await page.locator("input[type='file']").setInputFiles({
    buffer: Buffer.from(bytes),
    mimeType: "application/pdf",
    name,
  });
}

async function downloadBytes(page: Page, buttonName: string) {
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: buttonName }).click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];

  expect(stream).not.toBeNull();

  for await (const chunk of stream!) {
    chunks.push(Buffer.from(chunk));
  }

  return {
    bytes: Buffer.concat(chunks),
    filename: download.suggestedFilename(),
  };
}
