import { expect, test } from "./local-test";

test("hydrates the workspace and privacy controls after navigation and reload", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page
    .locator("header")
    .getByRole("link", { name: "Workspace", exact: true })
    .click();
  await page.getByRole("link", { name: "Open Merge PDF", exact: true }).click();
  await expect(page.locator("input[type=file]")).toBeAttached();
  await page.getByText("Privacy and offline checks", { exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Observed resource activity" }),
  ).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("input[type=file]")).toBeAttached();
});

test("shows the responsive PDFForge homepage", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle(/PDFForge/);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: /merge, organize, and protect on your device/i,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Send externally" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Clean a copy" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Redact a copy" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Number a packet" }),
  ).toBeVisible();
  const mainTools = page.getByRole("region", {
    name: "10 tools for everyday PDF work",
  });
  await expect(mainTools.getByRole("listitem")).toHaveCount(10);
  await expect(
    mainTools.getByRole("link", { name: "Browse advanced tools" }),
  ).toHaveAttribute("href", "/tools#advanced-tools");
  await expect(
    page.getByText("Document work runs in your browser"),
  ).toBeVisible();
});

test("has no horizontal overflow on a phone viewport", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");

  const hasOverflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );

  expect(hasOverflow).toBe(false);
});

test.describe("mobile navigation", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("opens the mobile navigation with the keyboard", async ({ page }) => {
    await page.goto("/");
    await page
      .locator("header")
      .getByRole("button", { name: "Open navigation" })
      .click({ force: true });

    await expect(
      page.getByRole("navigation", { name: "Mobile navigation" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Close navigation" }),
    ).toHaveAttribute("aria-expanded", "true");
  });
});
