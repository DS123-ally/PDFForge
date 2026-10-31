import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { performance as clock } from "node:perf_hooks";
import type { Page, TestInfo } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { test, expect } from "../e2e/local-test";
import { corpusProfiles, syntheticPdf, syntheticPng } from "./corpus";

type Metrics = {
  frames: number;
  maxFrameGapMs: number;
  rendererHeapPeakBytes: number | null;
};
async function startSampling(page: Page) {
  await page.evaluate(() => {
    const root = window as typeof window & {
      benchmark?: { stop: () => Metrics };
    };
    let active = true,
      frames = 0,
      maxFrameGapMs = 0,
      last = performance.now();
    let rendererHeapPeakBytes: number | null = null;
    function tick(now: number) {
      if (!active) return;
      frames++;
      maxFrameGapMs = Math.max(maxFrameGapMs, now - last);
      last = now;
      const memory = (
        performance as Performance & { memory?: { usedJSHeapSize: number } }
      ).memory;
      if (memory)
        rendererHeapPeakBytes = Math.max(
          rendererHeapPeakBytes ?? 0,
          memory.usedJSHeapSize,
        );
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
    root.benchmark = {
      stop: () => {
        active = false;
        return { frames, maxFrameGapMs, rendererHeapPeakBytes };
      },
    };
  });
}
async function stopSampling(page: Page) {
  return page.evaluate(() =>
    (
      window as typeof window & { benchmark: { stop: () => Metrics } }
    ).benchmark.stop(),
  );
}
async function record(info: TestInfo, data: Record<string, unknown>) {
  await mkdir("benchmark-results", { recursive: true });
  const report = {
    schema: "pdfforge.benchmark.v1",
    browser: info.project.name,
    measuredAt: new Date().toISOString(),
    viewport: info.project.use.viewport,
    ...data,
  };
  const name = `${info.project.name}-${data.scenario}.json`;
  await writeFile(
    `benchmark-results/${name}`,
    JSON.stringify(report, null, 2) + "\n",
  );
  await info.attach("benchmark", {
    body: JSON.stringify(report),
    contentType: "application/json",
  });
}

for (const profile of corpusProfiles)
  test(`${profile.id}: preflight and merge`, async ({
    page,
    browser,
  }, info) => {
    const source = await syntheticPdf(profile);
    await page.goto("/tools/merge-pdf");
    await startSampling(page);
    const begin = clock.now();
    await page.locator("input[type=file]").setInputFiles(
      ["a", "b"].map((suffix) => ({
        buffer: source,
        mimeType: "application/pdf",
        name: `${profile.id}-${suffix}.pdf`,
      })),
    );
    await expect(page.getByText("2 files ready")).toBeVisible();
    await expect(page.getByTestId("file-preflight")).toContainText(
      String(profile.pages * 2),
    );
    const checked = clock.now();
    await page.getByRole("button", { name: "Merge PDFs", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Your merged PDF is ready" }),
    ).toBeVisible();
    const complete = clock.now();
    const metrics = await stopSampling(page);
    const downloading = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Download merged PDF", exact: true })
      .click();
    const download = await downloading;
    const output = await readFile((await download.path())!);
    expect((await PDFDocument.load(output)).getPageCount()).toBe(
      profile.pages * 2,
    );
    await expect(page.getByTestId("local-queue-status")).toContainText(
      "Ready to process files on your device",
    );
    await record(info, {
      scenario: profile.id,
      operation: "preflight-and-merge",
      browserVersion: browser.version(),
      pages: profile.pages * 2,
      inputBytes: source.length * 2,
      inputSha256: createHash("sha256").update(source).digest("hex"),
      outputBytes: output.length,
      preflightMs: checked - begin,
      processingMs: complete - checked,
      ...metrics,
    });
  });

test("malformed and oversized image: bounded rejection", async ({
  page,
  browser,
}, info) => {
  await page.goto("/tools/merge-pdf");
  await startSampling(page);
  const begin = clock.now();
  await page.locator("input[type=file]").setInputFiles({
    buffer: Buffer.from("%PDF-1.7\nmalformed synthetic document"),
    name: "malformed.pdf",
    mimeType: "application/pdf",
  });
  await expect(
    page
      .getByText(/corrupt|could not be read|not a valid|not a readable/i)
      .first(),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Merge PDFs", exact: true }),
  ).toBeDisabled();
  const rejected = clock.now();
  const metrics = await stopSampling(page);
  await page.goto("/tools/images-to-pdf");
  const image = syntheticPng(8, 8);
  image.writeUInt32BE(30000, 16);
  image.writeUInt32BE(30000, 20);
  await page.locator("input[type=file]").setInputFiles({
    buffer: image,
    name: "huge-declared-image.png",
    mimeType: "image/png",
  });
  await expect(page.getByText(/megapixels/).first()).toBeVisible();
  await record(info, {
    scenario: "rejection",
    operation: "preflight-rejection",
    browserVersion: browser.version(),
    rejectionMs: rejected - begin,
    ...metrics,
  });
});

test("picture compression: cancel then retry", async ({
  page,
  browser,
}, info) => {
  const source = await syntheticPdf(corpusProfiles[1]);
  await page.goto("/tools/compress-pdf");
  await page.locator("input[type=file]").setInputFiles({
    buffer: source,
    name: "scan.pdf",
    mimeType: "application/pdf",
  });
  await expect(page.getByText("1 file ready")).toBeVisible();
  await page.getByText("Page pictures", { exact: true }).click();
  await page
    .getByRole("button", { name: "Compress PDF", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Cancel local job", exact: true }),
  ).toBeVisible();
  const cancelling = clock.now();
  await page
    .getByRole("button", { name: "Cancel local job", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Retry job", exact: true }),
  ).toBeVisible();
  const stopped = clock.now();
  await expect(
    page.getByRole("button", { name: "Download PDF", exact: true }),
  ).toHaveCount(0);
  await startSampling(page);
  const retry = clock.now();
  await page.getByRole("button", { name: "Retry job", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your PDF is ready" }),
  ).toBeVisible();
  const complete = clock.now();
  const metrics = await stopSampling(page);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF", exact: true }).click();
  const output = await readFile((await (await downloading).path())!);
  expect((await PDFDocument.load(output)).getPageCount()).toBe(12);
  await record(info, {
    scenario: "cancel-retry",
    operation: "picture-compression",
    browserVersion: browser.version(),
    pages: 12,
    inputBytes: source.length,
    outputBytes: output.length,
    cancellationMs: stopped - cancelling,
    processingMs: complete - retry,
    ...metrics,
  });
});
