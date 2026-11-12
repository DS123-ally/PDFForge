import { degrees, PDFDocument } from "pdf-lib";
import { createPngBytes } from "../fixtures/pdf";
import { expect, test } from "./local-test";

test("reviews sheet size, rotation, and image resolution on the correct page", async ({
  page,
}) => {
  const pdf = await PDFDocument.create();
  const image = await pdf.embedPng(new Uint8Array(createPngBytes()));
  const cover = pdf.addPage([612, 792]);
  cover.drawImage(image, { x: 30, y: 30, width: 16, height: 12 });
  pdf.addPage([613, 792]);
  const scan = pdf.addPage([420, 595]);
  scan.setRotation(degrees(90));
  scan.drawImage(image, { x: 0, y: 0, width: 420, height: 595 });
  await page.goto("/workspace#print-readiness");
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "packet.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await pdf.save()),
    });
  await page.getByRole("button", { name: "Check print readiness" }).click();
  await expect(
    page.getByText("1 of 3 pages flagged for review."),
  ).toBeVisible();
  await expect(page.getByLabel("Review page")).toHaveValue("3");
  await expect(page.getByText(/Different paper size/)).toBeVisible();
  await expect(page.getByText(/Rotation differs from/)).toBeVisible();
  await expect(page.getByText(/may print blurry/)).toBeVisible();
  await expect(page.getByLabel("Rendered PDF page 3")).toBeVisible();
  await page.getByLabel("Review page").selectOption("1");
  await expect(
    page.getByText("No issues found by these checks."),
  ).toBeVisible();
  await expect(page.getByLabel("Rendered PDF page 1")).toBeVisible();
});
