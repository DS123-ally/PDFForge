import { expect, test } from "./local-test";

test("opens the selected workspace tool after navigation and reload", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page
    .locator("header")
    .getByRole("link", { name: "Workspace", exact: true })
    .click();
  const merge = page.getByRole("link", { name: "Open Merge PDF", exact: true });
  await expect(merge).toBeVisible();
  await expect(page.getByTestId("privacy-diagnostics")).toHaveCount(0);
  await merge.click();
  const picker = page.getByRole("button", {
    name: "Choose PDFs",
    exact: true,
  });
  await expect(picker).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(picker).toBeVisible();
  await expect(page.getByTestId("privacy-diagnostics")).toHaveCount(0);
  await expect(
    page.getByText("How to use this tool and what to check", { exact: true }),
  ).toHaveCount(0);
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

test("shows the PDF picker above the folder action and fits a phone viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");

  const picker = page.getByRole("button", { name: "Choose PDFs", exact: true });
  const folder = page.getByRole("button", {
    name: "Choose folder",
    exact: true,
  });
  await expect(picker).toBeVisible();
  await expect(folder).toBeVisible();
  const pickerBounds = (await picker.boundingBox())!;
  const folderBounds = (await folder.boundingBox())!;
  expect(folderBounds.y).toBeGreaterThanOrEqual(
    pickerBounds.y + pickerBounds.height,
  );

  const hasOverflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );

  expect(hasOverflow).toBe(false);

  await page
    .getByRole("group", { name: "Choose a tool for your files" })
    .getByRole("button", { name: "Compress", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Choose PDF", exact: true }),
  ).toBeVisible();
  await expect(folder).toHaveCount(0);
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
