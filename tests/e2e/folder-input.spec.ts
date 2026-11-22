import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createPdfBytes } from "../fixtures/pdf";
import { expect, test } from "./local-test";

test("imports nested PDFs through the directory input and restores normal browsing", async ({
  page,
}, testInfo) => {
  const folder = testInfo.outputPath("packet");
  const pdf = await createPdfBytes({ pageCount: 1 });
  for (const sub of ["chapter10", "chapter2"]) {
    await mkdir(join(folder, sub), { recursive: true });
    await writeFile(join(folder, sub, "same.pdf"), pdf);
  }
  await writeFile(join(folder, "notes.txt"), "ignored");
  await page.addInitScript(() =>
    Object.defineProperty(window, "showDirectoryPicker", {
      configurable: true,
      value: undefined,
    }),
  );
  await page.goto("/workspace#merge-pdf");
  const choosing = page.waitForEvent("filechooser");
  await page
    .getByRole("button", { name: "Choose folder", exact: true })
    .click();
  await (await choosing).setFiles(folder);
  await expect(page.getByText("2 files ready", { exact: true })).toBeVisible();
  const items = page.getByRole("listitem").filter({ hasText: "same.pdf" });
  await expect(items.nth(0)).toContainText("chapter2/same.pdf");
  await expect(items.nth(1)).toContainText("chapter10/same.pdf");
  await expect(page.locator("input[type=file]")).not.toHaveAttribute(
    "webkitdirectory",
    "",
  );
});
