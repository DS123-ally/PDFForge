import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PDFDocument, StandardFonts } from "pdf-lib";
import JSZip from "jszip";

import { expect, test as localTest, type Page } from "./local-test";
import { createNetworkGate } from "./network-gate";
import { createPdfBytes, createTextPdfBytes } from "../fixtures/pdf";

const test = localTest.extend<{
  networkGate: Awaited<ReturnType<typeof createNetworkGate>>;
}>({
  networkGate: async ({}, runTest) => {
    const gate = await createNetworkGate();
    try {
      await runTest(gate);
    } finally {
      await gate.close();
    }
  },
  baseURL: async ({ networkGate }, runTest) => {
    await runTest(networkGate.url);
  },
});

test.describe.configure({ timeout: 240_000 });

async function prepare(page: Page, ocr: boolean, office = false) {
  await page.goto("/offline");
  await page.evaluate(async () => navigator.serviceWorker.ready);
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    )
    .toBe(true);
  await page.getByText("Privacy and offline checks", { exact: true }).click();
  await page.getByLabel("Include English OCR for offline use").setChecked(ocr);
  await page
    .getByLabel(/Include Office layout for offline use/)
    .setChecked(office);
  await page
    .getByRole("button", { name: "Prepare offline", exact: true })
    .click();
  await expect(page.getByTestId("offline-app-status")).toHaveText(
    "Saved workspace ready offline",
    { timeout: 120_000 },
  );
  if (ocr)
    await expect(page.getByTestId("offline-ocr-status")).toHaveText(
      "English OCR ready offline",
    );
  if (office)
    await expect(
      page.getByText("Office layout ready offline", { exact: true }),
    ).toBeVisible();
}

async function upload(page: Page, name: string, bytes: Uint8Array) {
  await page.locator("input[type='file'][accept*='.pdf']").setInputFiles({
    buffer: Buffer.from(bytes),
    mimeType: "application/pdf",
    name,
  });
  await expect(page.getByText("1 file ready")).toBeVisible();
}

async function downloadBytes(page: Page, name: string) {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name, exact: true }).click();
  const stream = await (await pending).createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

test("prints a presentation after an offline reload with the optional Office package", async ({
  browserName,
  context,
  networkGate,
  page,
}) => {
  await prepare(page, false, true);
  networkGate.seal();
  if (browserName !== "webkit") await context.setOffline(true);
  await page.goto("/workspace#powerpoint-to-pdf", {
    waitUntil: "domcontentloaded",
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page
    .locator("input[type=file][accept*='.pptx']")
    .setInputFiles("tests/fixtures/office/briefing.pptx");
  await expect(page.getByText("1 file ready")).toBeVisible();
  await expect(
    page
      .getByRole("list", { name: "Missing font families" })
      .getByText("Calibri", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Create PDF" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Your PDF is ready" }),
  ).toBeVisible({ timeout: 90_000 });
  const pdf = await PDFDocument.load(await downloadBytes(page, "Download PDF"));
  expect(pdf.getPageCount()).toBe(2);
  const size = pdf.getPages()[1].getSize();
  expect(size.width / size.height).toBeCloseTo(16 / 9, 2);
});

test("prepares a complete package, detects evicted assets, repairs and removes it", async ({
  context,
  networkGate,
  page,
}) => {
  await prepare(page, false);
  await expect(
    page.getByRole("heading", { name: "Observed resource activity" }),
  ).toBeVisible();
  await expect(page.getByTestId("offline-ocr-status")).toHaveText(
    "English OCR not prepared for offline use",
  );
  await page.evaluate(async () => {
    const name = (await caches.keys()).find((key) =>
      key.startsWith("pdfforge-offline-v1-"),
    )!;
    const cache = await caches.open(name);
    const request = (await cache.keys()).find((entry) =>
      entry.url.includes("/_next/static/"),
    )!;
    await cache.put(request, new Response("corrupted asset"));
  });
  await page.getByRole("button", { name: "Check saved assets" }).click();
  await expect(
    page.getByText(/saved assets are missing or invalid/),
  ).toBeVisible();
  await expect(page.getByTestId("offline-app-status")).toHaveText(
    "Full workspace not prepared for offline use",
  );
  await page
    .getByRole("button", { name: "Prepare offline", exact: true })
    .click();
  await expect(page.getByTestId("offline-app-status")).toHaveText(
    "Saved workspace ready offline",
    { timeout: 120_000 },
  );
  // A saved version can be complete but older than the currently served app.
  await page.evaluate(async () => {
    const name = (await caches.keys()).find((key) =>
      key.startsWith("pdfforge-offline-v1-"),
    )!;
    const cache = await caches.open(name);
    const record = await (await cache.match(
      "/__pdfforge_offline_package__",
    ))!.json();
    record.manifest.revision = "0".repeat(64);
    await cache.put(
      "/__pdfforge_offline_package__",
      new Response(JSON.stringify(record), {
        headers: { "content-type": "application/json" },
      }),
    );
  });
  await page.getByRole("button", { name: "Check saved assets" }).click();
  await expect(page.getByText(/newer app version is available/)).toBeVisible();
  await page
    .getByRole("button", { name: "Prepare offline", exact: true })
    .click();
  await expect(page.getByTestId("offline-app-status")).toHaveText(
    "Saved workspace ready offline",
    { timeout: 120_000 },
  );
  networkGate.seal();
  await context.setOffline(true);
  await page
    .getByRole("button", { name: "Prepare offline", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Offline readiness" }).getByRole("alert"),
  ).toContainText("Offline assets could not be verified or saved");
  await expect(
    page.getByRole("button", { name: "Prepare offline", exact: true }),
  ).toBeEnabled();
  await expect(page.getByTestId("offline-app-status")).toHaveText(
    "Saved workspace ready offline",
  );
  await context.setOffline(false);
  networkGate.open();
  await page.getByRole("button", { name: "Remove offline assets" }).click();
  await expect(page.getByTestId("offline-app-status")).toHaveText(
    "Full workspace not prepared for offline use",
  );
});

test("inspects, sanitizes, reviews native and scanned PII, redacts and checks output with the network offline", async ({
  browserName,
  context,
  networkGate,
  page,
}) => {
  test.skip(
    browserName === "webkit",
    "WebKit on Windows cannot reliably emulate offline service worker navigation; Chromium and Firefox exercise this gate.",
  );
  await prepare(page, true);
  networkGate.seal();
  await context.setOffline(true);
  // Fresh navigation and new input after network blocking: no document warm-up.
  await page.goto("/workspace#privacy-inspector", {
    waitUntil: "domcontentloaded",
  });
  const imageData = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 700;
    canvas.height = 240;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 700, 240);
    ctx.fillStyle = "black";
    ctx.font = "bold 42px Arial";
    ctx.fillText("jane@example.com", 35, 110);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  pdf.setTitle("PRIVATE-SOURCE-TITLE");
  pdf
    .addPage([700, 240])
    .drawText("john@example.com", { font, size: 28, x: 35, y: 150 });
  const image = await pdf.embedPng(Buffer.from(imageData, "base64"));
  pdf
    .addPage([700, 240])
    .drawImage(image, { x: 0, y: 0, width: 700, height: 240 });
  await upload(page, "PRIVATE-SOURCE-NAME.pdf", await pdf.save());
  await page
    .getByRole("button", { name: "Scan PDF", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Document inspection" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Sanitize PDF", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Your sanitized PDF is ready" }),
  ).toBeVisible();
  const sanitized = await downloadBytes(page, "Download PDF");
  expect((await PDFDocument.load(sanitized)).getTitle()).toBe("");

  await page.goto("/workspace#find-redact-pii", {
    waitUntil: "domcontentloaded",
  });
  await upload(page, "review.pdf", sanitized);
  await page
    .getByRole("button", { name: "Find matches", exact: true })
    .first()
    .click();
  await expect(
    page.getByText("john@example.com", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Scan textless pages with OCR" })
    .click();
  await expect(page.getByText("jane@example.com", { exact: true })).toBeVisible(
    { timeout: 90_000 },
  );
  await page.getByRole("button", { name: "Accept all pending" }).click();
  await page
    .getByRole("button", { name: "Redact accepted matches", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Review the output PDF" }),
  ).toBeVisible({ timeout: 90_000 });
  const output = await downloadBytes(page, "Download PDF");
  const reportBytes = await downloadBytes(page, "Download check report JSON");
  const report = JSON.parse(reportBytes.toString("utf8"));
  expect(report.output.sha256).toBe(
    createHash("sha256").update(output).digest("hex"),
  );
  for (const id of [
    "reopen",
    "page-count",
    "text-removal",
    "page-render",
    "rendered-text-removal",
  ]) {
    expect(report.checks).toContainEqual(
      expect.objectContaining({ id, status: "passed" }),
    );
  }
  expect(reportBytes.toString("utf8")).not.toMatch(
    /john@example|jane@example|PRIVATE-SOURCE/,
  );
  const storage = await page.evaluate(async () => {
    const cacheKeys = (
      await Promise.all(
        (await caches.keys())
          .filter((name) => name.startsWith("pdfforge-"))
          .map(async (name) =>
            (await (await caches.open(name)).keys()).map(
              (request) => new URL(request.url).pathname,
            ),
          ),
      )
    ).flat();
    const databases =
      "databases" in indexedDB ? await indexedDB.databases() : [];
    return {
      cacheKeys,
      local: Object.fromEntries(Object.entries(localStorage)),
      session: Object.keys(sessionStorage),
      databases: databases.map((db) => db.name),
    };
  });
  expect(storage.cacheKeys).toContain("/pwa-install-capture.js");
  const manifest: {
    app: Array<{ url: string }>;
    ocr: Array<{ url: string }>;
  } = JSON.parse(await readFile("public/offline-assets.json", "utf8"));
  const allowedCachePaths = new Set([
    "/",
    "/workspace",
    "/privacy",
    "/offline",
    "/tools",
    "/about",
    "/__pdfforge_offline_package__",
    ...[...manifest.app, ...manifest.ocr].map(
      ({ url }) => new URL(url, "https://pdfforge.test").pathname,
    ),
  ]);
  expect(
    storage.cacheKeys.filter((path) => !allowedCachePaths.has(path)),
  ).toEqual([]);
  expect(storage.local).toEqual({
    "forge.recent-tools.v1": JSON.stringify([
      "Find and Redact PII",
      "Privacy Inspector",
    ]),
  });
  expect(storage.session).toEqual([]);
  expect(storage.databases).toEqual([]);
});

test("runs batch failure and retry, conversion and compression after a fresh offline reload", async ({
  browserName,
  context,
  networkGate,
  page,
}) => {
  test.skip(
    browserName === "webkit",
    "Offline service worker navigation is covered by Chromium and Firefox.",
  );
  await prepare(page, false);
  networkGate.seal();
  await context.setOffline(true);
  await page.goto("/workspace#private-recipes", {
    waitUntil: "domcontentloaded",
  });
  await page.getByRole("button", { name: "Batch / separate outputs" }).click();
  const one = await createPdfBytes({ pageCount: 1 });
  const two = await createPdfBytes({ pageCount: 2 });
  await page.locator("input[type='file'][accept*='.pdf']").setInputFiles([
    {
      buffer: Buffer.from(one),
      name: "short.pdf",
      mimeType: "application/pdf",
    },
    { buffer: Buffer.from(two), name: "long.pdf", mimeType: "application/pdf" },
  ]);
  await expect(page.getByText("2 files ready")).toBeVisible();
  await page.getByLabel("Step to add").selectOption("rotate-pdf");
  await page.getByRole("button", { name: "Add step", exact: true }).click();
  await page.getByRole("textbox", { name: "Pages", exact: true }).fill("2");
  await page
    .getByRole("button", { name: "Run batch", exact: true })
    .first()
    .click();
  await expect(page.getByText("1 of 2 ready")).toBeVisible();
  await page
    .getByRole("button", { name: "Retry failed or unfinished (1)" })
    .click();
  await expect(page.getByText("1 of 2 ready")).toBeVisible();
  const zip = await JSZip.loadAsync(
    await downloadBytes(page, "Download 1 successful PDF as ZIP"),
  );
  expect(zip.file("long-recipe.pdf")).not.toBeNull();
  expect(zip.file("short-recipe.pdf")).toBeNull();

  await page.goto("/workspace#pdf-to-word", { waitUntil: "domcontentloaded" });
  const textPdf = await createTextPdfBytes("OFFLINE-CONVERSION");
  await upload(page, "notes.pdf", textPdf);
  await page
    .getByRole("button", { name: "Convert locally", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Your file is ready" }),
  ).toBeVisible();
  const word = await JSZip.loadAsync(
    await downloadBytes(page, "Download Word file"),
  );
  expect(await word.file("word/document.xml")!.async("string")).toContain(
    "OFFLINE-CONVERSION",
  );

  await page.goto("/workspace#compress-pdf", { waitUntil: "domcontentloaded" });
  await upload(page, "notes.pdf", textPdf);
  await page
    .getByRole("button", { name: "Compress PDF", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: /ready|original/i }).last(),
  ).toBeVisible();
});
