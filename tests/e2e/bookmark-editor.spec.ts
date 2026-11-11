import { test, expect } from "./local-test";
import { readFile } from "node:fs/promises";
import { createPdfBytes } from "../fixtures/pdf";

test("adds a nested page bookmark and reopens the downloaded outline", async ({
  page,
}) => {
  await page.goto("/workspace#bookmark-editor");
  const upload = page.locator("input[type=file]");
  await upload.setInputFiles({
    name: "chapters.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await createPdfBytes({ pageCount: 3 })),
  });
  await page.getByRole("button", { name: "Add bookmark" }).click();
  await page.getByLabel("Bookmark title").fill("Chapter one");
  await page.getByRole("button", { name: "Add bookmark" }).click();
  await page.getByLabel("Bookmark title").fill("Figures");
  await page.getByLabel("Destination page").fill("3");
  await page.getByRole("button", { name: "Nest under previous" }).click();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download bookmarked PDF" }).click();
  const download = await downloaded;
  expect(download.suggestedFilename()).toBe("chapters-bookmarked.pdf");
  await upload.setInputFiles({
    name: "reopened.pdf",
    mimeType: "application/pdf",
    buffer: await readFile((await download.path())!),
  });
  await expect(page.getByText("reopened.pdf", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Bookmark title")).toHaveValue("Chapter one");
  await page.getByRole("listbox").selectOption({ index: 1 });
  await expect(page.getByLabel("Destination page")).toHaveValue("3");
  await expect(
    page.getByRole("button", { name: "Move out one level" }),
  ).toBeEnabled();
});
