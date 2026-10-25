import { expect, test, type Page } from "@playwright/test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { PDFDocument, StandardFonts } from "pdf-lib";

test.describe.configure({ timeout: 60_000 });

test("scans an email and downloads a redacted copy without leaking the token", async ({
  page,
}) => {
  const leakedRequests: string[] = [];
  const source = await PDFDocument.create();
  const font = await source.embedFont(StandardFonts.Helvetica);
  source.addPage([320, 420]).drawText("Contact jane.secret@example.com", {
    font,
    size: 13,
    x: 24,
    y: 360,
  });
  source.addPage([320, 420]).drawText("Keep keep@example.com", {
    font,
    size: 13,
    x: 24,
    y: 360,
  });
  const sourcePdf = await source.save();

  page.on("request", (request) => {
    const body = request.postData() ?? "";

    if (request.method() === "POST" || body.includes("%PDF")) {
      leakedRequests.push(`${request.method()} ${request.url()}`);
    }
  });

  await page.goto("/workspace#privacy-risk-scanner");
  await addPdfFile(page, "leaky.pdf", sourcePdf);
  await expect(page.getByText("1 file ready")).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText("jane.secret@example.com")).toBeVisible({
    timeout: 20_000,
  });
  await expect(
    page.getByText("2 pending · 0 accepted · 0 rejected"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Download sanitized PDF" }).first(),
  ).toBeDisabled();
  await page
    .getByRole("button", {
      name: "Reject Email Address suggestion 1 on page 2",
    })
    .click();
  await expect(
    page.getByText("1 pending · 0 accepted · 1 rejected"),
  ).toBeVisible();
  await page
    .getByRole("button", {
      name: "Accept Email Address suggestion 1 on page 1",
    })
    .click();
  await expect(
    page.getByText("0 pending · 1 accepted · 1 rejected"),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Download redacted PDF" })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Your redacted PDF is ready" }),
  ).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText("Visible redaction check: Pass")).toBeVisible();
  await expect(page.getByText("Requested metadata removal")).toBeVisible();
  await expect(page.getByText("Requested attachment removal")).toBeVisible();

  const download = await downloadBytes(page, "Download PDF");
  const output = await PDFDocument.load(download.bytes);

  expect(download.filename).toBe("leaky-redacted.pdf");
  expect(download.bytes.toString("latin1")).not.toContain(
    "jane.secret@example.com",
  );
  expect(output.getPageCount()).toBe(2);
  const loadingTask = getDocument({
    data: new Uint8Array(download.bytes),
  });
  try {
    const rendered = await loadingTask.promise;
    const secondPage = await rendered.getPage(2);
    const text = await secondPage.getTextContent();
    expect(
      text.items.map((item) => ("str" in item ? item.str : "")).join(" "),
    ).toContain("keep@example.com");
  } finally {
    await loadingTask.destroy();
  }
  expect(leakedRequests).toEqual([]);
});

test("adds OCR findings to the privacy review queue", async ({ page }) => {
  test.setTimeout(120_000);
  const imageData = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 700;
    canvas.height = 240;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "black";
    context.font = "bold 42px Arial";
    context.fillText("jane@example.com", 35, 110);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const source = await PDFDocument.create();
  const image = await source.embedPng(Buffer.from(imageData, "base64"));
  source
    .addPage([700, 240])
    .drawImage(image, { x: 0, y: 0, width: 700, height: 240 });

  await page.goto("/workspace#privacy-risk-scanner");
  await addPdfFile(page, "risk-scan.pdf", await source.save());
  await expect(
    page.getByRole("button", { name: "Scan textless pages with OCR" }),
  ).toBeVisible({ timeout: 20_000 });
  await page
    .getByRole("button", { name: "Scan textless pages with OCR" })
    .click();
  await expect(page.getByText("jane@example.com", { exact: true })).toBeVisible(
    { timeout: 90_000 },
  );
  await page
    .getByRole("button", {
      name: "Accept Email Address suggestion 1 on page 1",
    })
    .click();
  await page
    .getByRole("button", { name: "Download redacted PDF" })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Review the output PDF" }),
  ).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText("Visible redaction check: Pass")).toHaveCount(0);
  await expect(page.getByText("OCR redaction coverage")).toBeVisible();
  const reportDownload = await downloadBytes(
    page,
    "Download check report JSON",
  );
  const report = JSON.parse(reportDownload.bytes.toString("utf8"));
  expect(report.checks).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: "ocr-regions", status: "not_checked" }),
      expect.objectContaining({ id: "metadata", status: "passed" }),
      expect.objectContaining({ id: "attachments", status: "passed" }),
    ]),
  );
  expect(reportDownload.bytes.toString("utf8")).not.toContain(
    "jane@example.com",
  );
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
