import { PDFDocument } from "pdf-lib";
import { readFile, writeFile } from "node:fs/promises";
import { test, expect } from "./local-test";
import { createPngBytes } from "../fixtures/pdf";

test("builds a printable front-and-back sheet and invalidates changed output", async ({
  page,
}, testInfo) => {
  await page.goto("/workspace#id-card-sheet");
  const images = await page.evaluate(() => {
    return ["FRONT", "BACK"].map((side, index) => {
      const canvas = document.createElement("canvas");
      canvas.width = 856;
      canvas.height = 540;
      const context = canvas.getContext("2d")!;
      context.fillStyle = index ? "#ecfdf5" : "#eff6ff";
      context.fillRect(0, 0, 856, 540);
      context.fillStyle = index ? "#047857" : "#1d4ed8";
      context.fillRect(0, 0, 856, 90);
      context.fillStyle = "#ffffff";
      context.font = "bold 34px sans-serif";
      context.fillText("SAMPLE CARD · " + side, 32, 58);
      context.fillStyle = "#172554";
      context.font = "32px sans-serif";
      context.fillText(
        index ? "For layout testing only" : "Sample Person",
        40,
        210,
      );
      context.font = "25px sans-serif";
      context.fillText("DEMO — NO REAL ID DATA", 40, 440);
      return canvas.toDataURL("image/png").split(",")[1];
    });
  });
  for (const [index, side] of ["Front", "Back"].entries()) {
    await page
      .getByRole("region", { name: side + " image", exact: true })
      .locator("input[type=file]")
      .setInputFiles({
        name: side.toLowerCase() + ".png",
        mimeType: "image/png",
        buffer: Buffer.from(images[index], "base64"),
      });
    await expect(
      page.getByAltText(side + " image preview", { exact: true }),
    ).toBeVisible();
  }
  await page
    .getByRole("button", { name: "Build ID card sheet", exact: true })
    .click();
  const downloadButton = page.getByRole("button", {
    name: "Download ID card sheet",
    exact: true,
  });
  await expect(downloadButton).toBeVisible();
  const rendered = page.getByLabel("Rendered PDF page 1");
  await expect(rendered).toBeVisible();
  await expect(page.getByText("Rendering page", { exact: true })).toHaveCount(
    0,
  );
  const pixels = await rendered.evaluate((canvas: HTMLCanvasElement) =>
    canvas.toDataURL("image/png"),
  );
  await writeFile(
    testInfo.outputPath("id-card-sheet.png"),
    Buffer.from(pixels.split(",")[1], "base64"),
  );
  const downloadEvent = page.waitForEvent("download");
  await downloadButton.click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("id-card-sheet.pdf");
  const pdf = await PDFDocument.load(await readFile((await download.path())!));
  expect(pdf.getPageCount()).toBe(1);
  expect(pdf.getPage(0).getWidth()).toBeCloseTo((210 * 72) / 25.4, 2);
  expect(pdf.getPage(0).getHeight()).toBeCloseTo((297 * 72) / 25.4, 2);

  await page
    .getByRole("combobox", { name: "Layout", exact: true })
    .selectOption("horizontal");
  await expect(downloadButton).toHaveCount(0);
  await page.getByLabel("Card width (mm)", { exact: true }).fill("100");
  await expect(
    page.getByRole("region", { name: "ID sheet settings" }).getByRole("alert"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Build ID card sheet", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("Card width (mm)", { exact: true }).fill("75");
  await page
    .getByRole("combobox", { name: "Placement on A4", exact: true })
    .selectOption("center");
  await page
    .getByRole("button", { name: "Rotate back left", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Build ID card sheet", exact: true })
    .click();
  await expect(downloadButton).toBeVisible();
  await page.getByRole("button", { name: "Start over", exact: true }).click();
  await expect(downloadButton).toHaveCount(0);
  await expect(page.getByAltText("Front image preview")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Build ID card sheet", exact: true }),
  ).toBeDisabled();
});

test("supports a front-only sheet on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tools/id-card-sheet");
  await page
    .getByRole("region", { name: "Front image", exact: true })
    .locator("input[type=file]")
    .setInputFiles({
      name: "front.png",
      mimeType: "image/png",
      buffer: createPngBytes(),
    });
  await page
    .getByLabel("Show Front and Back labels", { exact: true })
    .uncheck();
  await page
    .getByRole("button", { name: "Build ID card sheet", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Download ID card sheet", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
});
