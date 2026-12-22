import { expect, test } from "./local-test";
import { PDFDocument } from "pdf-lib";

test("compress PDF shows both fidelity modes before a file is chosen", async ({
  page,
}) => {
  await page.goto("/tools/compress-pdf");

  await expect(
    page.getByRole("heading", { level: 1, name: "Compress PDF" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Lossless rewrite", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Page pictures", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Compress PDF", exact: true }).first(),
  ).toBeDisabled();
});

test("target size reports the actual result and uses picture quality only when chosen", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const source = await PDFDocument.create();
  source.addPage([320, 420]);
  const attachment = new Uint8Array(120_000);
  let seed = 12345;
  for (let index = 0; index < attachment.length; index += 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    attachment[index] = seed >>> 24;
  }
  await source.attach(attachment, "random.bin", {
    mimeType: "application/octet-stream",
  });
  const original = await source.save();
  expect(original.byteLength).toBeGreaterThan(20 * 1024);

  await page.goto("/tools/compress-pdf");
  await page.locator("input[type='file']").setInputFiles({
    buffer: Buffer.from(original),
    mimeType: "application/pdf",
    name: "large.pdf",
  });
  await expect(page.getByText("1 file ready")).toBeVisible();
  await page
    .getByRole("spinbutton", { name: "Target size (MB, optional)" })
    .fill("0.02");
  await page
    .getByRole("button", { name: "Compress PDF", exact: true })
    .first()
    .click();
  await expect(page.getByText(/Target not reached \(20/)).toBeVisible();
  await expect(
    page.getByText(/Lossless rewriting could not reach the target/),
  ).toBeVisible();

  await page.getByText("Page pictures", { exact: true }).click();
  await page
    .getByRole("button", { name: "Compress PDF", exact: true })
    .first()
    .click();
  await expect(page.getByText(/Target met \(20/)).toBeVisible({
    timeout: 45_000,
  });
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  const outputBytes = Buffer.concat(chunks);
  expect(outputBytes.byteLength).toBeLessThanOrEqual(
    Math.round(0.02 * 1024 * 1024),
  );
  expect((await PDFDocument.load(outputBytes)).getPageCount()).toBe(1);
  const savings = (
    ((original.byteLength - outputBytes.byteLength) / original.byteLength) *
    100
  ).toFixed(1);
  await expect(
    page.getByRole("region", { name: "Compression comparison", exact: true }),
  ).toContainText(`${savings}% saved`);
});

test("compression comparison keeps before/after pages and zoom synchronized", async ({
  page,
}) => {
  const source = await PDFDocument.create();
  source
    .addPage([220, 300])
    .drawText("Original page one", { x: 10, y: 250, size: 12 });
  source
    .addPage([220, 300])
    .drawText("Original page two", { x: 10, y: 250, size: 12 });
  await page.goto("/tools/compress-pdf");
  const fixture = {
    buffer: Buffer.from(await source.save()),
    mimeType: "application/pdf",
    name: "compare.pdf",
  };
  await expect(async () => {
    await page.locator("input[type='file']").setInputFiles(fixture);
    await expect(page.getByText("1 file ready")).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 30000 });
  await page
    .getByRole("button", { name: "Compress PDF", exact: true })
    .first()
    .click();
  const original = page.getByRole("region", {
    name: "Original PDF",
    exact: true,
  });
  const compressed = page.getByRole("region", {
    name: "Compressed PDF",
    exact: true,
  });
  await expect(
    original.getByRole("button", { name: "Next page" }),
  ).toBeEnabled();
  await expect(
    compressed.getByRole("button", { name: "Next page" }),
  ).toBeEnabled();
  await original.getByRole("button", { name: "Next page" }).click();
  await expect(compressed.getByLabel("Rendered PDF page 2")).toBeVisible();
  await compressed.getByRole("button", { name: "Zoom in" }).click();
  await expect(original.getByRole("toolbar")).toContainText("125%");
  await expect(compressed.getByRole("toolbar")).toContainText("125%");
  await compressed.getByRole("button", { name: "Previous page" }).click();
  await expect(original.getByLabel("Rendered PDF page 1")).toBeVisible();
  await page
    .getByRole("spinbutton", { name: "Target size (MB, optional)" })
    .fill("1");
  await expect(
    page.getByRole("region", { name: "Compression comparison", exact: true }),
  ).toHaveCount(0);
});

test("picture mode processes more than 80 pages without a fixed page cap", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const source = await PDFDocument.create();
  for (let index = 0; index < 81; index += 1) source.addPage([100, 120]);
  await page.goto("/tools/compress-pdf");
  await page.locator("input[type='file']").setInputFiles({
    buffer: Buffer.from(await source.save()),
    mimeType: "application/pdf",
    name: "many-pages.pdf",
  });
  await expect(page.getByText("1 file ready")).toBeVisible();
  await page.getByText("Page pictures", { exact: true }).click();
  await page
    .getByRole("button", { name: "Compress PDF", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Your PDF is ready" }),
  ).toBeVisible({ timeout: 90_000 });
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  expect((await PDFDocument.load(Buffer.concat(chunks))).getPageCount()).toBe(
    81,
  );
});
