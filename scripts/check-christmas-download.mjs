import { chromium } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";

const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "--port", "3107"],
  { stdio: "ignore" },
);
let browser;
try {
  for (let i = 0; i < 60; i++) {
    try {
      await fetch("http://127.0.0.1:3107/");
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const pdf = await PDFDocument.create();
  pdf.addPage([300, 400]);
  const buffer = Buffer.from(await pdf.save());
  for (const [tool, day, reduced] of [
    ["merge-pdf", 21, false],
    ["compress-pdf", 27, false],
    ["compress-pdf", 27, true],
    ["compress-pdf", 28, false],
  ]) {
    const page = await browser.newPage({
      viewport: { width: 360, height: 800 },
      reducedMotion: reduced ? "reduce" : "no-preference",
    });
    await page.clock.setFixedTime(new Date(2026, 11, day, 12));
    await page.goto(`http://127.0.0.1:3107/tools/${tool}`);
    await page.waitForFunction(() => {
      const input = document.querySelector('input[type="file"]');
      return (
        input &&
        Object.keys(input).some((key) => key.startsWith("__reactProps"))
      );
    });
    await page.locator('input[type="file"]').setInputFiles(
      tool === "merge-pdf"
        ? [
            { buffer, name: "one.pdf", mimeType: "application/pdf" },
            { buffer, name: "two.pdf", mimeType: "application/pdf" },
          ]
        : { buffer, name: "test.pdf", mimeType: "application/pdf" },
    );
    await page
      .getByRole("button", {
        name: tool === "merge-pdf" ? "Merge PDFs" : "Compress PDF",
        exact: true,
      })
      .filter({ visible: true })
      .first()
      .click();
    const button = page.getByRole("button", {
      name: tool === "merge-pdf" ? "Download merged PDF" : "Download PDF",
      exact: true,
    });
    await button.waitFor({ timeout: 60000 });
    const message = page.getByText("Wrapped and ready! 🎁", { exact: true });
    if (day >= 21 && day <= 27) {
      await message.waitFor();
      const svg = button.locator("..").locator('svg[viewBox="0 0 200 180"]');
      if (tool === "merge-pdf") {
        const rect = await button.boundingBox();
        if (rect.y >= 800)
          assert.equal(
            await svg.count(),
            0,
            "Burst must wait while below viewport",
          );
      }
      await button.scrollIntoViewIfNeeded();
      await svg.waitFor({ state: "attached" });
      assert.equal(await svg.locator("path").count(), 20);
      assert.equal(
        await svg.evaluate((el) => getComputedStyle(el).pointerEvents),
        "none",
      );
      assert.equal(
        await svg.evaluate((el) => getComputedStyle(el).display === "none"),
        reduced,
      );
      if (!reduced) {
        await page.waitForFunction(() => {
          const star = document.querySelector(
            'svg[viewBox="0 0 200 180"] path',
          );
          return star && Number(getComputedStyle(star).opacity) > 0.1;
        });
        await page.waitForTimeout(1200);
        assert.equal(
          await svg
            .locator("path")
            .first()
            .evaluate((el) => getComputedStyle(el).opacity),
          "0",
        );
      }
    } else {
      assert.equal(await message.count(), 0);
    }
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    const downloaded = page.waitForEvent("download");
    await button.click();
    await downloaded;
    console.log(
      `PASS ${tool}, December ${day}, 360px, reduced motion ${reduced}, download clickable`,
    );
    await page.close();
  }
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  await page.clock.setFixedTime(new Date(2026, 11, 27, 12));
  await page.goto("http://127.0.0.1:3107/tools/compress-pdf");
  await page.waitForFunction(() => {
    const input = document.querySelector('input[type="file"]');
    return (
      input && Object.keys(input).some((key) => key.startsWith("__reactProps"))
    );
  });
  await page.locator('input[type="file"]').setInputFiles({
    buffer: Buffer.from("%PDF-1.7\nbroken"),
    name: "broken.pdf",
    mimeType: "application/pdf",
  });
  const process = page
    .getByRole("button", { name: "Compress PDF", exact: true })
    .first();
  if (await process.isEnabled()) {
    await process.click();
    await page
      .getByText("Compression failed", { exact: true })
      .waitFor({ timeout: 60000 });
  } else {
    await page.getByRole("alert").first().waitFor();
  }
  assert.equal(
    await page.getByText("Wrapped and ready! 🎁", { exact: true }).count(),
    0,
  );
  console.log("PASS invalid PDF has no celebration");
} finally {
  await browser?.close();
  server.kill();
}
