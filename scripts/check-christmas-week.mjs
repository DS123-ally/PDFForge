import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";

const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "--port", "3108"],
  { stdio: "ignore" },
);
let browser;
try {
  let ready = false;
  for (let i = 0; i < 90; i++) {
    try {
      ready = (
        await fetch("http://127.0.0.1:3108/", {
          signal: AbortSignal.timeout(1000),
        })
      ).ok;
      if (ready) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert(ready, "Production server did not start");
  browser = await chromium.launch({ headless: true, channel: "msedge" });
  for (const width of [360, 768, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    for (let day = 20; day <= 28; day++) {
      await page.clock.setFixedTime(new Date(2026, 11, day, 12));
      await page.goto("http://127.0.0.1:3108/");
      const strip = page.locator("[data-christmas-week-strip]");
      await expect(strip).toHaveCount(day >= 21 && day <= 27 ? 1 : 0);
      if (day >= 21 && day <= 27) {
        await expect(strip).toHaveAttribute("data-nosnippet", "");
        await expect(strip.locator("p")).toHaveCount(1);
      }
    }
    await page.goto("http://127.0.0.1:3108/tools/merge-pdf");
    await expect(page.locator("[data-christmas-week-strip]")).toHaveCount(0);
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log("Christmas banner checks passed");
} finally {
  await browser?.close();
  server.kill();
}
