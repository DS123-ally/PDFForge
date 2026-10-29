import { PDFDocument } from "pdf-lib";

import { createPdfBytes, createPngBytes } from "../fixtures/pdf";
import { expect, test } from "./local-test";

test.describe.configure({ timeout: 60_000 });

test("install action explains mobile browser installation without a prompt", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Install PDFForge" }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByText("Add PDFForge to your home screen"),
  ).toBeVisible();
  await expect(page.getByText(/Open this site in Safari/)).toBeVisible();
  await expect(page.getByText(/Open this site in Chrome/)).toBeVisible();
});

test("phone layouts stay within the viewport and expose installation steps", async ({
  page,
}) => {
  for (const path of ["/", "/tools", "/workspace#merge-pdf", "/offline"]) {
    await page.goto(path);
    await expect(page.locator("header")).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
      `${path} should fit a phone viewport`,
    ).toBe(true);
  }

  await expect(
    page.getByRole("heading", { name: "Install PDFForge on your device" }),
  ).toBeVisible();
  await expect(
    page.getByText("Open this site in Safari, tap Share", { exact: false }),
  ).toBeVisible();
  const manifest = await page.evaluate(async () =>
    (await fetch("/manifest.webmanifest")).json(),
  );
  expect(manifest).toMatchObject({ id: "/", display: "standalone" });
});

test("a phone can merge and download PDFs locally", async ({ page }) => {
  await page.goto("/workspace#merge-pdf");
  await page.locator("input[type=file]").setInputFiles([
    {
      buffer: Buffer.from(await createPdfBytes({ pageCount: 1 })),
      mimeType: "application/pdf",
      name: "mobile-first.pdf",
    },
    {
      buffer: Buffer.from(await createPdfBytes({ pageCount: 1 })),
      mimeType: "application/pdf",
      name: "mobile-second.pdf",
    },
  ]);
  await expect(page.getByText("2 files ready")).toBeVisible();
  await page.getByRole("button", { name: "Merge PDFs" }).click();
  await expect(
    page.getByRole("heading", { name: "Your merged PDF is ready" }),
  ).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download merged PDF" }).click();
  const download = await downloadPromise;
  const chunks: Buffer[] = [];
  const stream = await download.createReadStream();
  expect(stream).not.toBeNull();
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  expect((await PDFDocument.load(Buffer.concat(chunks))).getPageCount()).toBe(
    2,
  );
});

test("a phone can import a photo and create a scan", async ({ page }) => {
  await page.goto("/workspace#scan-document");
  await page.getByTestId("scan-gallery-input").setInputFiles({
    buffer: createPngBytes(),
    mimeType: "image/png",
    name: "mobile-photo.png",
  });
  await expect(
    page.getByRole("heading", { name: "Pages in this scan" }),
  ).toBeVisible();
  await page.getByRole("checkbox", { name: /on-device OCR/i }).uncheck();
  await page.getByRole("button", { name: "Create scanned PDF" }).click();
  await expect(
    page.getByRole("heading", { name: "Your scan PDF is ready" }),
  ).toBeVisible();
});
