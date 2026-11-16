import { expect, test } from "./local-test";
import { createPdfBytes } from "../fixtures/pdf";

test("workspace routes tools, separates settings, and resizes panels with the keyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/workspace#split-pdf");
  const pdf = await createPdfBytes({ pageCount: 2 });
  await page.locator("input[type=file]").setInputFiles({
    buffer: Buffer.from(pdf),
    name: "layout.pdf",
    mimeType: "application/pdf",
  });
  const options = page.getByRole("complementary", {
    name: "Tool options",
    exact: true,
  });
  const preview = page.getByRole("region", {
    name: "Document preview and results",
  });
  await expect(
    options.getByRole("heading", { name: "Split settings" }),
  ).toBeVisible();
  await expect(preview.locator("canvas").first()).toBeVisible();
  const divider = page.getByRole("separator", { name: "Resize options panel" });
  const original = Number(await divider.getAttribute("aria-valuenow"));
  await divider.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(divider).toHaveAttribute("aria-valuenow", String(original + 16));
  await page
    .getByRole("navigation", { name: "Choose a workspace tool" })
    .getByRole("link", { name: "Compare PDF", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Compare PDF", exact: true }),
  ).toBeVisible();
  await expect(page.locator("input[type=file]")).toHaveCount(2);
  await page
    .locator("header")
    .getByRole("link", { name: "Workspace", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Your PDF workspace" }),
  ).toBeVisible();
  await page.goBack();
  await expect(
    page.getByRole("heading", { level: 1, name: "Compare PDF", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Workspace status")).toContainText(
    "Document processing on this device",
  );
});

for (const width of [375, 1024]) {
  test(`workspace fits a ${width}px viewport`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/workspace");
    await expect(
      page.getByRole("heading", { name: "Your PDF workspace" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await page
      .getByRole("link", { name: "Open Annotate and Sign PDF", exact: true })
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
}

test("tool page remains usable with text enlarged to 200 percent", async ({
  page,
}) => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/tools/merge-pdf");
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await expect(
      page.getByRole("heading", { level: 1, name: "Merge PDF" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Choose PDF files" }),
    ).toBeVisible();
    const pdf = Buffer.from(await createPdfBytes({ pageCount: 1 }));
    await page.locator("input[type=file]").setInputFiles([
      { buffer: pdf, name: "first.pdf", mimeType: "application/pdf" },
      { buffer: pdf, name: "second.pdf", mimeType: "application/pdf" },
    ]);
    await expect(page.getByText("2 files ready")).toBeVisible();
    await expect(
      page.getByRole("listitem").filter({ hasText: "first.pdf" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
      `Enlarged text should fit at ${width}px`,
    ).toBe(true);
  }
});
