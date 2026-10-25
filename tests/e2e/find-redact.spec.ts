import { expect, test, type Page } from "@playwright/test";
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
    page.getByRole("heading", { name: "Your PDF is ready" }),
  ).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText("Visible redaction check: Pass")).toBeVisible();

  const download = await downloadBytes(page, "Download PDF");
  const output = await PDFDocument.load(download.bytes);

  expect(download.filename).toBe("secret-redacted.pdf");
  expect(download.bytes.toString("latin1")).not.toContain("CONFIDENTIAL-TOKEN");
  expect(output.getPageCount()).toBe(2);
  expect(leakedRequests).toEqual([]);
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
