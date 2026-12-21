import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";

const expected = {
  21: "🎄 Christmas Week is on • Try PDFForge free • No uploads",
  22: "🎁 Merge your files into one neat PDF • Try PDFForge",
  23: "❄️ Big file? Compress your PDF on your device • Try PDFForge",
  24: "🌟 Christmas Eve • Lock your PDF with a password • Try PDFForge",
  25: "🎅 Merry Christmas from PDFForge • Your files stay home",
  26: "✂️ Need just a few pages? Split your PDF • Try PDFForge",
  27: "🎄 Last day of Christmas Week • Try PDFForge free • No uploads",
};
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "--port", "3108"],
  { stdio: "ignore" },
);
let browser;
try {
  for (let i = 0; i < 90; i++) {
    try {
      await fetch("http://127.0.0.1:3108/", {
        signal: AbortSignal.timeout(1000),
      });
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  browser = await chromium.launch({ headless: true, channel: "msedge" });
  await mkdir("test-results/christmas-week", { recursive: true });
  const errors = [];
  for (const width of [360, 768, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: "no-preference",
    });
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (msg) => {
      if (
        msg.type() === "error" &&
        /hydration|Minified React error/.test(msg.text())
      )
        errors.push(msg.text());
    });
    for (let day = 20; day <= 28; day++) {
      await page.clock.setFixedTime(new Date(2026, 11, day, 12));
      const response = await page.goto("http://127.0.0.1:3108/", {
        waitUntil: "domcontentloaded",
      });
      assert.equal(
        response.status(),
        200,
        `Homepage failed on December ${day}`,
      );
      const strip = page.locator("[data-christmas-week-strip]");
      if (!expected[day]) {
        assert.equal(await strip.isVisible(), false);
        assert.equal(
          await strip.evaluate((el) => el.getBoundingClientRect().height),
          0,
        );
        continue;
      }
      const panel = strip.locator(`[data-day="${day}"]`);
      await panel.locator('[data-ready="true"]').waitFor();
      assert.equal(
        await panel.locator("p.sr-only").textContent(),
        expected[day],
      );
      assert.equal(
        await strip.evaluate((el) => el.getBoundingClientRect().height),
        38,
      );
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
      );
      const bounds = await strip.boundingBox();
      const header = await page.locator("header").boundingBox();
      assert(bounds.y >= header.y + header.height, "Strip overlaps header");
      const lights = await page
        .locator('header [class*="lights"]')
        .boundingBox();
      if (lights)
        assert(
          bounds.y >= lights.y + lights.height,
          "Strip overlaps string lights",
        );
      const hero = await page
        .locator("#main-content > section")
        .first()
        .boundingBox();
      assert(
        bounds.y + bounds.height <= hero.y,
        "Strip covers the homepage hero",
      );
      const group = panel
        .locator('[aria-hidden="true"]')
        .first()
        .locator(":scope > div")
        .first();
      const distance = await group.evaluate(
        (el) => el.getBoundingClientRect().width,
      );
      const viewport = await panel
        .locator("[data-ticker-viewport]")
        .evaluate((el) => el.clientWidth);
      assert(
        distance >= viewport,
        "Not enough copies for a seamless wide-screen loop",
      );
      const track = panel.locator('[data-ready="true"]');
      const duration = await track.evaluate((el) =>
        parseFloat(getComputedStyle(el).animationDuration),
      );
      assert(
        Math.abs(distance / duration - 50) < 0.05,
        "Speed differs from 50px/s",
      );
      const snapshot = await strip.ariaSnapshot();
      assert.equal(
        snapshot.split(expected[day]).length - 1,
        1,
        "Screen reader message repeats",
      );
      if (day === 21) {
        await strip.hover();
        assert.equal(
          await track.evaluate((el) => getComputedStyle(el).animationPlayState),
          "running",
        );
        assert.equal(await strip.getByRole("button").count(), 0);
        await strip.evaluate((el) => {
          el.tabIndex = -1;
          el.focus();
        });
        assert.equal(
          await track.evaluate((el) => getComputedStyle(el).animationPlayState),
          "running",
        );
        await strip.evaluate((el) => {
          el.blur();
          el.removeAttribute("tabindex");
        });
        const appearance = await strip.evaluate((el) => {
          const style = getComputedStyle(el);
          return {
            background: style.backgroundColor,
            border: style.borderTopWidth,
            shadow: style.boxShadow,
            color: style.color,
          };
        });
        assert.equal(appearance.background, "rgba(0, 0, 0, 0)");
        assert.equal(appearance.border, "0px");
        assert.equal(appearance.shadow, "none");
        assert.equal(appearance.color, "rgb(28, 25, 23)");
        const unit = panel.locator("[data-ticker-unit]").first();
        assert.equal(
          await unit
            .getByText("Christmas Week is on", { exact: true })
            .evaluate((el) => getComputedStyle(el).color),
          "rgb(185, 28, 28)",
        );
        for (const separator of await unit
          .locator("span")
          .filter({ hasText: /^•$/ })
          .all()) {
          const spacing = await separator.evaluate((el) => {
            const style = getComputedStyle(el);
            return [style.marginLeft, style.marginRight, style.color];
          });
          assert.deepEqual(spacing, ["12px", "12px", "rgb(237, 195, 100)"]);
        }
        assert.equal(
          await panel
            .locator("[data-ticker-viewport]")
            .evaluate((el) => el.clientWidth),
          width,
        );
        await page.screenshot({
          path: `test-results/christmas-week/${width}.png`,
        });
        await page.emulateMedia({ reducedMotion: "reduce" });
        assert.equal(await track.isVisible(), false);
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        );
        await page.screenshot({
          path: `test-results/christmas-week/${width}-reduced.png`,
        });
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await page.setViewportSize({
          width: width === 360 ? 1440 : 360,
          height: 900,
        });
        await page.waitForFunction(() => {
          const viewport = document.querySelector(
            '[data-day="21"] [data-ticker-viewport]',
          );
          const track = viewport?.querySelector('[data-ready="true"]');
          const group = track?.firstElementChild;
          return (
            viewport &&
            group &&
            group.getBoundingClientRect().width >= viewport.clientWidth
          );
        });
        await page.setViewportSize({ width, height: 900 });
      }
    }
    console.log(
      `PASS ${width}px: December 20–28, transparent strip, balanced spacing, continuous 50px/s motion and reduced motion`,
    );
    await page.close();
  }
  // Hold hydration scripts to verify that the date script reserves space before React runs.
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  await page.clock.setFixedTime(new Date(2026, 11, 21, 12));
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("http://127.0.0.1:3108/", { waitUntil: "commit" });
  const strip = page.locator("[data-christmas-week-strip]");
  await strip.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const before = await strip.boundingBox();
  assert.equal(before.height, 38);
  release();
  await strip.locator('[data-ready="true"]').waitFor();
  const after = await strip.boundingBox();
  assert.equal(after.height, before.height);
  assert.equal(after.y, before.y);
  await page.goto("http://127.0.0.1:3108/tools/merge-pdf");
  assert.equal(await page.locator("[data-christmas-week-strip]").count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS pre-hydration space, no hydration errors, homepage only");
} finally {
  await browser?.close();
  server.kill();
}
