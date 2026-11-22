import { advancedTools, tools } from "../../src/config/tools";
import { expect, test } from "./local-test";

test("keeps both collections searchable and preserves advanced tool URLs", async ({
  page,
}) => {
  await page.goto("/tools");
  const main = page.getByRole("region", { name: "Main tools" });
  const advanced = page.getByRole("region", { name: "Advanced tools" });
  await expect(main.getByRole("link")).toHaveCount(10);
  await expect(advanced.getByRole("link")).toHaveCount(advancedTools.length);

  await page.getByRole("button", { name: "Convert", exact: true }).click();
  await expect(main.getByRole("link", { name: /Images to PDF/ })).toBeVisible();
  await expect(
    advanced.getByRole("link", { name: /Word to PDF/ }),
  ).toBeVisible();
  await page
    .getByRole("searchbox", { name: "Search PDF tools" })
    .fill("Word to PDF");
  await expect(main).toHaveCount(0);
  await expect(advanced.getByRole("link")).toHaveCount(1);
  await advanced.getByRole("link").click();
  await expect(page).toHaveURL(/\/tools\/word-to-pdf$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Word to PDF" }),
  ).toBeVisible();
});

test("collection navigation resets filters and legacy category links still work", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/tools#Security");
  const security = page.getByRole("button", { name: "Security", exact: true });
  await expect(security).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => {
    document.documentElement.dataset.navigationProbe = "kept";
  });
  await page
    .getByRole("searchbox", { name: "Search PDF tools" })
    .fill("no-such-tool");
  await page
    .locator("header")
    .getByRole("link", { name: "Advanced tools", exact: true })
    .click();
  const advanced = page.getByRole("region", { name: "Advanced tools" });
  await expect(advanced.getByRole("link")).toHaveCount(advancedTools.length);
  await expect(
    page.getByRole("searchbox", { name: "Search PDF tools" }),
  ).toHaveValue("");
  await expect(
    page.getByRole("heading", { name: "Advanced tools", exact: true }),
  ).toBeInViewport();
  await page
    .getByRole("navigation", { name: "Tool collections" })
    .getByRole("link", { name: /Main tools/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "Main tools", exact: true }),
  ).toBeInViewport();

  await page
    .getByRole("searchbox", { name: "Search PDF tools" })
    .fill("no-such-tool");
  await page
    .locator("header")
    .getByRole("link", { name: "All tools", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Main tools" }).getByRole("link"),
  ).toHaveCount(10);
  await expect(advanced.getByRole("link")).toHaveCount(advancedTools.length);
  await expect(page.locator("html")).toHaveAttribute(
    "data-navigation-probe",
    "kept",
  );
});

for (const route of ["/", "/tools", "/workspace"]) {
  test(`${route} fits a phone with text enlarged to 200 percent`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(route);
    await expect(
      page.getByRole("button", { name: "Find a tool", exact: true }),
    ).toBeEnabled();
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
      route,
    ).toBe(true);
  });
}

test("workspace search and the command palette still open advanced tools", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/workspace");
  await expect(
    page.getByRole("region", { name: "Main tools" }).getByRole("link"),
  ).toHaveCount(10);
  await expect(
    page.getByRole("region", { name: "Advanced tools" }).getByRole("link"),
  ).toHaveCount(advancedTools.length);
  await page
    .getByRole("searchbox", { name: "Filter workspace tools" })
    .fill("recipe");
  await page
    .getByRole("link", { name: "Open PDF Workflows", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "PDF Workflows" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Find a tool", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Find a tool" });
  await expect(dialog.getByRole("option")).toHaveCount(tools.length);
  await expect(
    dialog.getByRole("group", { name: "Recently used" }).getByRole("option"),
  ).toContainText("PDF Workflows");
  await expect(
    dialog
      .getByRole("group", { name: "Other tools" })
      .getByRole("option")
      .first(),
  ).toContainText("Merge PDF");
  const search = dialog.getByRole("combobox", {
    name: "Search workspace tools",
  });
  await search.fill("Compare PDF");
  await search.press("Enter");
  await expect(
    page.getByRole("heading", { level: 1, name: "Compare PDF" }),
  ).toBeVisible();
  const rail = page.getByRole("navigation", {
    name: "Choose a workspace tool",
  });
  await expect(rail.getByRole("link")).toHaveCount(tools.length);
  await expect(
    rail.getByRole("link", { name: "Compare PDF", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

test("every tool search understands the same everyday tasks", async ({
  page,
}) => {
  await page.goto("/tools");
  await expect(
    page.getByRole("button", { name: "Find a tool", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("searchbox", { name: "Search PDF tools" })
    .fill("JPG to PDF");
  await expect(
    page.getByRole("region", { name: "Main tools" }).getByRole("link"),
  ).toHaveCount(1);
  await expect(page.getByRole("link", { name: /Images to PDF/ })).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(
    page.getByRole("region", { name: "Main tools" }).getByRole("link"),
  ).toHaveCount(10);

  await page
    .getByRole("banner")
    .getByRole("link", { name: "Workspace", exact: true })
    .click();
  await expect(page).toHaveURL(/\/workspace$/);
  const hubSearch = page.getByRole("searchbox", {
    name: "Filter workspace tools",
  });
  await hubSearch.fill("join PDFs");
  await expect(
    page.getByRole("link", { name: "Open Merge PDF", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Security", exact: true }).click();
  await expect(
    page.getByText("No tools match your search.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(hubSearch).toHaveValue("");
  await expect(
    page.getByRole("button", { name: "All", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");

  await page
    .getByRole("link", { name: "Combine PDFs with Merge PDF", exact: true })
    .click();
  await expect(page).toHaveURL(/\/workspace#merge-pdf$/);
  const rail = page.getByRole("navigation", {
    name: "Choose a workspace tool",
  });
  await rail
    .getByRole("searchbox", { name: "Filter tools" })
    .fill("JPG to PDF");
  await expect(rail.getByRole("link")).toHaveCount(1);
  await expect(
    rail.getByRole("link", { name: "Images to PDF", exact: true }),
  ).toBeVisible();
  await rail.getByRole("button", { name: "Clear tool search" }).click();
  await expect(rail.getByRole("link")).toHaveCount(tools.length);

  await page.getByRole("button", { name: "Find a tool", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Find a tool" });
  await dialog.getByRole("combobox").fill("reduce size");
  await expect(dialog.getByRole("option")).toHaveCount(1);
  await expect(dialog.getByRole("option")).toContainText("Compress PDF");
  await dialog.getByRole("combobox").press("Enter");
  await expect(page).toHaveURL(/\/workspace#compress-pdf$/);
});

test("quick tasks open the intended tools on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/workspace");
  const quickStart = page.getByRole("region", {
    name: "What would you like to do?",
  });
  await expect(quickStart.getByRole("link")).toHaveCount(4);
  await quickStart
    .getByRole("link", { name: "Sign a document with Annotate and Sign PDF" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Annotate and Sign PDF" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
});
