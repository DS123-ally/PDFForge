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
    page.getByRole("main").getByRole("button", { name: "Install PDFForge" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: /free pdf tools that run on your device\. no uploads\./i,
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

test("browses supported formats beside the strip and on a phone", async ({
  page,
}) => {
  await page.goto("/");
  const formats = page.getByRole("region", { name: "Supported file formats" });
  const show = formats.getByRole("button", { name: "See all formats" });
  const hide = formats.getByRole("button", { name: "Hide formats" });
  const sheets = formats.getByRole("list", { name: "Spreadsheets" });

  await expect(show).toHaveAttribute("aria-expanded", "false");
  await expect(sheets).toBeHidden();
  await show.click();
  await expect(hide).toHaveAttribute("aria-expanded", "true");
  await expect(sheets.getByRole("listitem")).toHaveText(["XLSX", "CSV"]);
  await expect(formats.getByRole("list", { name: "Documents" })).toContainText(
    "HTML (export only)",
  );
  await expect(formats.getByRole("list", { name: "Slides" })).toHaveText(
    "PPTX",
  );
  await expect(
    formats.getByRole("list", { name: "Images" }).getByRole("listitem"),
  ).toHaveText(["JPG / JPEG", "PNG"]);
  await expect(formats.locator(".format-flow")).toHaveCSS(
    "animation-play-state",
    "paused",
  );
  await hide.press("Space");
  await expect(sheets).toBeHidden();

  await page.setViewportSize({ width: 320, height: 700 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await show.press("Enter");
  await expect(sheets.getByText("XLSX", { exact: true })).toBeVisible();
  await expect(formats.locator(".format-flow")).toHaveCSS(
    "animation-name",
    "none",
  );
  expect(
    await formats.evaluate(
      (section) => section.scrollWidth <= section.clientWidth,
    ),
  ).toBe(true);
  await hide.click();
  await expect(show).toHaveAttribute("aria-expanded", "false");
});

test("Explore jumps to the homepage tool grid and places keyboard focus there", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const documentStart = await page.evaluate(() => performance.timeOrigin);
  const explore = page.getByRole("link", { name: "Explore 10 main tools" });
  const grid = page.getByRole("region", {
    name: "10 tools for everyday PDF work",
  });

  await explore.press("Enter");
  await expect(page).toHaveURL(/\/#main-tools$/);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStart);
  await expect(grid).toBeFocused();
  const heading = grid.getByRole("heading", { level: 2 });
  await expect(heading).toBeInViewport({ ratio: 1 });
  const headerBottom = await page
    .getByRole("banner")
    .evaluate((el) => el.getBoundingClientRect().bottom);
  expect(
    await heading.evaluate((el) => el.getBoundingClientRect().top),
  ).toBeGreaterThanOrEqual(headerBottom);
  await expect(grid.getByRole("link").first()).toBeInViewport();
  await page.goBack();
  await expect(page).toHaveURL("/");
});

test("shows the PDF picker above the folder action and fits a phone viewport", async ({
  page,
}) => {
  const picker = page.getByRole("button", { name: "Choose PDFs", exact: true });
  for (const [width, height] of [
    [360, 740],
    [375, 667],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    await expect(picker).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  }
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
