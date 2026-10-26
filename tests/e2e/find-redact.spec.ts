import { expect, test, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { PDFDocument, StandardFonts } from "pdf-lib";

test.describe.configure({ timeout: 60_000 });

test("finds a phrase and redacts it so it cannot be copied back out", async ({
  page,
}) => {
  const leakedRequests: string[] = [];
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  pdf.addPage([320, 420]);
  pdf.addPage([320, 420]).drawText("Keep CONFIDENTIAL-TOKEN in this file", {
    font,
    size: 16,
    x: 32,
    y: 360,
  });
  const sourcePdf = await pdf.save();

  page.on("request", (request) => {
    const body = request.postData() ?? "";

    if (request.method() === "POST" || body.includes("%PDF")) {
      leakedRequests.push(`${request.method()} ${request.url()}`);
    }
  });

  await page.goto("/workspace#find-redact-pii");
  await addPdfFile(page, "secret.pdf", sourcePdf);
  await expect(page.getByText("1 file ready")).toBeVisible({
    timeout: 15_000,
  });
  await page.getByLabel("Email addresses").uncheck();
  await page.getByLabel("Phone numbers").uncheck();
  await page.getByLabel("ID-like numbers").uncheck();
  await page.getByLabel("Custom phrase").fill("CONFIDENTIAL-TOKEN");
  await page.getByRole("button", { name: "Find matches" }).first().click();
  await expect(page.getByText("CONFIDENTIAL-TOKEN")).toBeVisible({
    timeout: 20_000,
  });
  await expect(
    page.getByText(/Manual review needed: no selectable text/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Redact accepted matches" }).first(),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "View Custom phrase suggestion 1 on page 2" })
    .click();
  await expect(page.locator("select").first()).toHaveValue("2");
  await page
    .getByRole("button", {
      name: "Reject Custom phrase suggestion 1 on page 2",
    })
    .click();
  await expect(
    page.getByRole("button", { name: "Redact accepted matches" }).first(),
  ).toBeDisabled();
  await page
    .getByRole("button", {
      name: "Accept Custom phrase suggestion 1 on page 2",
    })
    .click();
  await page
    .getByRole("button", { name: "Redact accepted matches" })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Review the output PDF" }),
  ).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText("Visible redaction check: Pass")).toBeVisible();

  const download = await downloadBytes(page, "Download PDF");
  const output = await PDFDocument.load(download.bytes);
  const reportDownload = await downloadBytes(
    page,
    "Download check report JSON",
  );
  const report = JSON.parse(reportDownload.bytes.toString("utf8"));

  expect(download.filename).toBe("secret-redacted.pdf");
  expect(download.bytes.toString("latin1")).not.toContain("CONFIDENTIAL-TOKEN");
  expect(output.getPageCount()).toBe(2);
  expect(report.schema).toBe("forge.output-check.v1");
  expect(report.output.sha256).toBe(
    createHash("sha256").update(download.bytes).digest("hex"),
  );
  expect(report.checks).toContainEqual(
    expect.objectContaining({ id: "text-removal", status: "passed" }),
  );
  expect(report.checks).toContainEqual(
    expect.objectContaining({ id: "page-render", status: "passed" }),
  );
  expect(report.checks).toContainEqual(
    expect.objectContaining({ id: "rendered-text-removal", status: "passed" }),
  );
  expect(reportDownload.bytes.toString("utf8")).not.toContain(
    "CONFIDENTIAL-TOKEN",
  );
  expect(reportDownload.bytes.toString("utf8")).not.toContain("secret.pdf");
  expect(leakedRequests).toEqual([]);
});

test("reviews OCR suggestions and manual boxes on a scanned page", async ({
  page,
}) => {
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
  const pdf = await PDFDocument.create();
  const image = await pdf.embedPng(Buffer.from(imageData, "base64"));
  pdf
    .addPage([700, 240])
    .drawImage(image, { x: 0, y: 0, width: 700, height: 240 });

  await page.goto("/workspace#find-redact-pii");
  await addPdfFile(page, "scan.pdf", await pdf.save());
  await expect(page.getByText("1 file ready")).toBeVisible();
  await page.getByRole("button", { name: "Find matches" }).first().click();
  await expect(
    page.getByRole("button", { name: "Scan textless pages with OCR" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Scan textless pages with OCR" })
    .click();
  await expect(page.getByText("jane@example.com", { exact: true })).toBeVisible(
    { timeout: 90_000 },
  );
  await page
    .getByRole("button", {
      name: "Accept Email addresses suggestion 1 on page 1",
    })
    .click();
  await page.getByRole("button", { name: "Draw manual redaction box" }).click();
  const preview = page.getByLabel("Highlighted matches on the current page");
  const bounds = await preview.boundingBox();
  expect(bounds).not.toBeNull();
  await page.mouse.move(
    bounds!.x + bounds!.width * 0.7,
    bounds!.y + bounds!.height * 0.65,
  );
  await page.mouse.down();
  await page.mouse.move(
    bounds!.x + bounds!.width * 0.85,
    bounds!.y + bounds!.height * 0.8,
  );
  await page.mouse.up();
  await expect(
    page.getByText("Manual redaction box", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Redact accepted matches" })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Review the output PDF" }),
  ).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText("OCR redaction coverage")).toBeVisible();
  await expect(page.getByText("Manual redaction coverage")).toBeVisible();
  const download = await downloadBytes(page, "Download PDF");
  expect((await PDFDocument.load(download.bytes)).getPageCount()).toBe(1);
  const reportDownload = await downloadBytes(
    page,
    "Download check report JSON",
  );
  const report = JSON.parse(reportDownload.bytes.toString("utf8"));
  expect(report.checks).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: "ocr-regions", status: "not_checked" }),
      expect.objectContaining({ id: "manual-regions", status: "not_checked" }),
      expect.objectContaining({ id: "image-pages", status: "not_checked" }),
    ]),
  );
  expect(reportDownload.bytes.toString("utf8")).not.toContain(
    "jane@example.com",
  );
  expect(reportDownload.bytes.toString("utf8")).not.toContain("scan.pdf");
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
