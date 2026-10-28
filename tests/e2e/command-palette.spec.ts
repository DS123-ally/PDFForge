import { expect, test } from "./local-test";

test("finds and opens workspace tools with keyboard shortcuts", async ({
  page,
}) => {
  await page.goto("/workspace");
  const trigger = page.getByRole("button", {
    name: "Find a tool",
    exact: true,
  });
  await expect(trigger).toBeVisible();
  await trigger.focus();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Find a tool" });
  const search = dialog.getByRole("combobox", {
    name: "Search workspace tools",
  });
  await expect(search).toBeFocused();
  await search.fill("remove metadata");
  await expect(dialog.getByRole("option")).toHaveCount(1);
  await search.press("Enter");
  await expect(dialog).not.toBeVisible();
  await expect(page).toHaveURL(/\/workspace#remove-metadata$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Remove Metadata" }),
  ).toBeVisible();

  await page.keyboard.press("Meta+k");
  await expect(search).toBeFocused();
  await search.fill("no-such-tool-12345");
  await expect(
    dialog.getByText("No tools found.", { exact: false }),
  ).toBeVisible();
  await search.press("Enter");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
});

test("keeps focus in the palette and restores it on close", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/workspace");
  const trigger = page.getByRole("button", {
    name: "Find a tool",
    exact: true,
  });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Find a tool" });
  const search = dialog.getByRole("combobox", {
    name: "Search workspace tools",
  });
  await search.fill("pdf");
  await search.press("ArrowDown");
  const active = await search.getAttribute("aria-activedescendant");
  await expect(
    dialog.locator('[role="option"][aria-selected="true"]'),
  ).toHaveAttribute("id", active!);
  await page.keyboard.press("Tab");
  expect(
    await page.evaluate(
      () => document.activeElement?.closest("dialog") !== null,
    ),
  ).toBe(true);
  await dialog.getByRole("button", { name: "Close tool search" }).click();
  await expect(trigger).toBeFocused();
});
