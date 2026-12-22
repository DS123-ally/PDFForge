import { PDFDocument } from "pdf-lib";

import { createPngBytes, createTextPdfBytes } from "../fixtures/pdf";
import { expect, test, type Page } from "./local-test";

test.describe.configure({ timeout: 90_000 });

test("adds, edits, undoes and downloads local PDF overlays", async ({
  page,
}) => {
  await page.goto("/workspace#annotate-pdf");
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: "contract.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await createTextPdfBytes("Original contract terms")),
    });
  await expect(
    page.getByRole("button", { name: "Add overlay", exact: true }),
  ).toBeEnabled({ timeout: 20_000 });
  await page
    .getByLabel("Overlay text", { exact: true })
    .fill("Reviewed locally");
  await page.getByRole("button", { name: "Add overlay", exact: true }).click();
  await page.getByLabel("Overlay type").selectOption("highlight");
  await page.getByRole("button", { name: "Add overlay", exact: true }).click();
  await expect(
    page.getByLabel("Document overlays").getByRole("listitem"),
  ).toHaveCount(2);
  await page
    .getByRole("button", { name: "Remove overlay 2", exact: true })
    .click();
  await expect(
    page.getByLabel("Document overlays").getByRole("listitem"),
  ).toHaveCount(1);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(
    page.getByLabel("Document overlays").getByRole("listitem"),
  ).toHaveCount(2);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(
    page.getByLabel("Document overlays").getByRole("listitem"),
  ).toHaveCount(1);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(
    page.getByLabel("Document overlays").getByRole("listitem"),
  ).toHaveCount(2);
  await page.getByLabel("Overlay type").selectOption("signature");
  await page.getByLabel("Signature name").fill("Dinesh");
  await page.getByRole("button", { name: "Use typed signature" }).click();
  await page.getByRole("button", { name: "Add overlay", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Redo", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("Overlay type").selectOption("image");
  await page.getByLabel("Overlay image", { exact: true }).setInputFiles({
    name: "stamp.png",
    mimeType: "image/png",
    buffer: await createValidPng(page),
  });
  await expect(
    page.getByText("Image ready for placement", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add overlay", exact: true }).click();
  await page
    .getByRole("button", { name: "Overlay 4: image, page 1", exact: true })
    .click();
  await page
    .getByRole("spinbutton", { name: "left %", exact: true })
    .fill("20");
  await page
    .getByRole("button", { name: "Update overlay", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Overlay 4: image, page 1", exact: true })
    .click();
  await expect(
    page.getByRole("spinbutton", { name: "left %", exact: true }),
  ).toHaveValue("20");
  await page.getByRole("button", { name: "Export annotated PDF" }).click();
  await expect(
    page.getByRole("heading", { name: "Annotated PDF ready" }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(
    page.getByText(
      /Visual signatures do not verify identity or use certificates/,
    ),
  ).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download annotated PDF" }).click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  const output = await PDFDocument.load(Buffer.concat(chunks));
  expect(output.getPageCount()).toBe(1);
  expect(download.suggestedFilename()).toBe("contract-annotated.pdf");
  await page
    .getByRole("button", { name: "Clear document and overlays" })
    .click();
  await expect(page.getByLabel("Document overlays")).toHaveCount(0);
});

async function createValidPng(page: Page) {
  const encoded = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 16;
    canvas.height = 12;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#172554";
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  return Buffer.from(encoded, "base64");
}

test("creates a drawn visual signature and rejects an oversized overlay header", async ({
  page,
}) => {
  await page.goto("/tools/annotate-pdf");
  await page.getByLabel("Overlay type").selectOption("signature");
  await page.getByRole("button", { name: "Use drawn signature" }).click();
  await expect(
    page.getByText("Draw a signature before using it.", { exact: true }),
  ).toBeVisible();
  const pad = page.getByLabel("Draw a visual signature");
  const bounds = await pad.boundingBox();
  expect(bounds).not.toBeNull();
  await page.mouse.move(bounds!.x + 20, bounds!.y + 30);
  await page.mouse.down();
  await page.mouse.move(bounds!.x + 80, bounds!.y + 50, { steps: 8 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Use drawn signature" }).click();
  await expect(
    page.getByText("Image ready for placement", { exact: true }),
  ).toBeVisible();
  const huge = createPngBytes();
  huge.writeUInt32BE(100_000, 16);
  huge.writeUInt32BE(100_000, 20);
  await page
    .getByLabel("Upload signature image")
    .setInputFiles({ name: "huge.png", mimeType: "image/png", buffer: huge });
  await expect(
    page.getByText("Use a valid PNG or JPEG smaller than 16 megapixels.", {
      exact: true,
    }),
  ).toBeVisible();
});
