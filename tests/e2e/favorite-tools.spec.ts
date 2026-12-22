import { expect, test } from "./local-test";

test("pins tools locally across directory, workspace and reloads", async ({
  page,
}) => {
  await page.goto("/tools");
  await page
    .getByRole("button", { name: "Pin Merge PDF", exact: true })
    .click();
  let favorites = page.getByRole("region", { name: "Favorite tools" });
  await expect(
    favorites.getByRole("link", { name: "Merge PDF", exact: true }),
  ).toHaveAttribute("href", "/tools/merge-pdf");
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("forge.favorite-tools.v1")!),
    ),
  ).toEqual(["Merge PDF"]);
  await page.reload();
  await expect(favorites).toBeVisible();
  await page.goto("/workspace");
  favorites = page.getByRole("region", { name: "Favorite tools" });
  await favorites.getByRole("link", { name: "Merge PDF", exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Merge PDF" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Unpin Merge PDF", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("region", { name: "Favorite tools" }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem("forge.favorite-tools.v1")),
  ).toBeNull();
});
