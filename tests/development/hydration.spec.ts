import { expect, test, type Page } from "@playwright/test";

function watchHydration(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /hydration|hydrated.*(?:match|mismatch)|server rendered html|server-rendered html/i.test(
        message.text(),
      )
    )
      errors.push(message.text());
  });
  return errors;
}

test("development chunks remain fresh through reload and workspace navigation", async ({
  page,
}) => {
  const errors = watchHydration(page);
  const chunkPolicies: string[] = [];
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.startsWith("/_next/static/chunks/"))
      chunkPolicies.push(response.headers()["cache-control"] ?? "");
  });
  await page.goto("/");
  const scriptUrls = await page
    .locator('script[src*="/_next/static/chunks/"]')
    .evaluateAll((scripts) =>
      scripts.map((script) => (script as HTMLScriptElement).src),
    );
  expect(scriptUrls.length).toBeGreaterThan(0);
  for (const src of scriptUrls)
    expect(new URL(src).searchParams.get("dpl")).toBe("pdfforge-dev-cache-v2");
  await page.getByRole("button", { name: "Find a tool", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Find a tool" });
  await dialog
    .getByRole("combobox", { name: "Search workspace tools" })
    .fill("annotate");
  await dialog
    .getByRole("combobox", { name: "Search workspace tools" })
    .press("Enter");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Annotate and Sign PDF",
      exact: true,
    }),
  ).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Annotate and Sign PDF",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Find a tool", exact: true }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Close tool search" }).click();
  expect(chunkPolicies.length).toBeGreaterThan(0);
  for (const policy of chunkPolicies) {
    expect(policy).toMatch(/no-store|no-cache/);
    expect(policy).not.toContain("immutable");
  }
  expect(errors).toEqual([]);
});

test("switching a PWA origin to development releases only PDFForge's public caches", async ({
  page,
}) => {
  const errors = watchHydration(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Find a tool", exact: true }).click();
  await page.getByRole("button", { name: "Close tool search" }).click();
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    await navigator.serviceWorker.ready;
    await caches.open("pdfforge-offline-v1-development-test");
    await caches.open("pdfforge-dev-unrelated-test");
  });
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    )
    .toBe(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("button", { name: "Find a tool", exact: true }),
  ).toBeEnabled();
  await expect
    .poll(
      async () =>
        page
          .evaluate(async () => ({
            controlled: Boolean(navigator.serviceWorker.controller),
            registered: (await navigator.serviceWorker.getRegistrations()).some(
              (registration) =>
                registration.active?.scriptURL === location.origin + "/sw.js",
            ),
            appCaches: (await caches.keys()).filter(
              (name) =>
                name.startsWith("pdfforge-shell-") ||
                name.startsWith("pdfforge-offline-v1-"),
            ),
          }))
          .catch(() => null),
      { timeout: 30_000 },
    )
    .toEqual({ controlled: false, registered: false, appCaches: [] });
  expect(
    await page.evaluate(() => caches.has("pdfforge-dev-unrelated-test")),
  ).toBe(true);
  await page.evaluate(() => caches.delete("pdfforge-dev-unrelated-test"));
  await page.getByRole("button", { name: "Find a tool", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Find a tool" })).toBeVisible();
  expect(errors).toEqual([]);
});
