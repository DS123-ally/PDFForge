import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "--port", "3106"],
  { stdio: "ignore" },
);
for (let attempt = 0; attempt < 60; attempt++) {
  try {
    await fetch("http://127.0.0.1:3106/");
    break;
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}
const browser = await chromium.launch({ headless: true, channel: "msedge" });
try {
  for (const width of [360, 768, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.clock.install({ time: new Date(2026, 11, 27, 12) });
    await page.goto("http://127.0.0.1:3106/", {
      waitUntil: "domcontentloaded",
    });
    const scene = page.locator(
      'footer [aria-hidden="true"]:has(svg[viewBox="0 0 230 110"])',
    );
    await scene.waitFor();
    const result = await scene.evaluate((el) => ({
      height: el.getBoundingClientRect().height,
      width: el.getBoundingClientRect().width,
      pageWidth: document.documentElement.scrollWidth,
      previousBottom: el.previousElementSibling?.getBoundingClientRect().bottom,
      top: el.getBoundingClientRect().top,
    }));
    console.log(width, result);
    if (result.pageWidth > width || result.previousBottom > result.top)
      throw Error("Layout overflow or overlap");
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (theme) =>
          document.documentElement.classList.toggle("dark", theme === "dark"),
        theme,
      );
      await page.emulateMedia({ reducedMotion: "reduce" });
      const motion = await scene
        .locator("circle")
        .first()
        .evaluate((el) => getComputedStyle(el).animationName);
      if (motion !== "none") throw Error(`Motion remains enabled in ${theme}`);
    }
    await page.close();
  }
} finally {
  await browser.close();
  server.kill();
}
