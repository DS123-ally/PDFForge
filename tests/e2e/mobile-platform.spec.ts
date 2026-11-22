import { PDFDocument } from "pdf-lib";

import { createPdfBytes, createPngBytes } from "../fixtures/pdf";
import { expect, test } from "./local-test";

test.describe.configure({ timeout: 60_000 });

test.describe("Samsung Internet installation guidance", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36",
  });

  test("does not launch the install prompt and directs users to Chrome", async ({
    page,
  }) => {
    test.skip(test.info().project.name !== "android-chrome");
    await page.goto("/");
    await page.evaluate(() => {
      const event = new Event("beforeinstallprompt", { cancelable: true });
      Object.assign(event, {
        prompt: () => {
          document.documentElement.dataset.pwaPromptCalled = "yes";
          return Promise.resolve();
        },
        userChoice: Promise.resolve({ outcome: "accepted" }),
      });
      window.dispatchEvent(event);
    });

    await page.getByRole("button", { name: "Install PDFForge" }).click();
    await expect(
      page.getByText(/Samsung Internet may create an Android app/),
    ).toBeVisible();
    await expect(page.locator("html")).not.toHaveAttribute(
      "data-pwa-prompt-called",
      "yes",
    );

    await page.goto("/offline#install");
    await expect(
      page.getByText(/Open this site in Chrome to install PDFForge/),
    ).toBeVisible();
  });
});

test("mobile install menu explains when Chrome has no install prompt", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .locator("header")
    .getByRole("button", { name: "Open navigation" })
    .click();
  await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("link", { name: "Installation steps & offline" })
    .click();

  await expect(page).toHaveURL(/\/offline#install$/);
  await expect(
    page.getByText(/A one-tap install prompt is not available right now/),
  ).toBeVisible();
});

test("mobile install prompt remains available after navigation", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(event, {
      prompt: () => {
        document.documentElement.dataset.pwaPromptCalled = "yes";
        return Promise.resolve();
      },
      userChoice: Promise.resolve({ outcome: "accepted" }),
    });
    window.dispatchEvent(event);
  });

  await page
    .locator("header")
    .getByRole("link", { name: "Workspace", exact: true })
    .click();
  await expect(page).toHaveURL(/\/workspace$/);
  await page
    .locator("header")
    .getByRole("button", { name: "Open navigation" })
    .click();
  await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("link", { name: "Install PDFForge" })
    .click();

  await expect(page.locator("html")).toHaveAttribute(
    "data-pwa-prompt-called",
    "yes",
  );
  await expect(page).toHaveURL(/\/workspace$/);
});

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

test("mobile tool pages put the right file picker before privacy details", async ({
  page,
}) => {
  await page.goto("/tools/merge-pdf");
  const choosePdfs = page.getByRole("button", {
    name: "Choose PDFs",
    exact: true,
  });
  await expect(choosePdfs).toBeVisible();
  await expect(page.getByRole("button", { name: "Merge PDFs" })).toHaveCount(0);
  expect(
    await page.evaluate(() => {
      const picker = document.querySelector("input[type=file]");
      const diagnostics = document.querySelector(
        '[data-testid="privacy-diagnostics"]',
      );
      return Boolean(
        picker &&
        diagnostics &&
        picker.compareDocumentPosition(diagnostics) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      );
    }),
  ).toBe(true);

  const pdf = Buffer.from(await createPdfBytes({ pageCount: 1 }));
  const choosing = page.waitForEvent("filechooser");
  await choosePdfs.click();
  const chooser = await choosing;
  expect(chooser.isMultiple()).toBe(true);
  await chooser.setFiles([
    { buffer: pdf, mimeType: "application/pdf", name: "first.pdf" },
    { buffer: pdf, mimeType: "application/pdf", name: "second.pdf" },
  ]);
  await expect(page.getByRole("button", { name: "Merge PDFs" })).toBeEnabled();

  await page.goto("/tools/word-to-pdf");
  await expect(
    page.getByRole("button", { name: "Choose file", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Drop your file here, or browse")).toBeVisible();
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
