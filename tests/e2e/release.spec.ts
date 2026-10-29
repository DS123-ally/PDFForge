import { expect, test } from "./local-test";

test("describes supported browsers for release", async ({ page }) => {
  await page.goto("/about");

  await expect(
    page.getByRole("heading", { name: "Supported browsers" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      /Automated tests target Chromium, Firefox, and WebKit engines/i,
    ),
  ).toBeVisible();
});
