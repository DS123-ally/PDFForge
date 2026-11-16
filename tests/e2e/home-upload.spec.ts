import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";

import { createPdfBytes, createPngBytes } from "../fixtures/pdf";
import { expect, test, type Page } from "./local-test";

type Upload = { name: string; mimeType: string; buffer: Buffer };

async function dropOnHomepage(page: Page, files: Upload[]) {
  // Programmatic drops do not wait for React event handlers to hydrate.
  await expect(
    page.getByRole("button", { name: "Find a tool", exact: true }),
  ).toBeEnabled();
  await page
    .locator("#drop-files section")
    .first()
    .evaluate(
      (element, entries) => {
        const transfer = new DataTransfer();
        for (const entry of entries) {
          const bytes = Uint8Array.from(atob(entry.base64), (character) =>
            character.charCodeAt(0),
          );
          transfer.items.add(
            new File([bytes], entry.name, { type: entry.mimeType }),
          );
        }
        element.dispatchEvent(
          new DragEvent("drop", {
            bubbles: true,
            cancelable: true,
            dataTransfer: transfer,
          }),
        );
      },
      files.map((file) => ({
        name: file.name,
        mimeType: file.mimeType,
        base64: file.buffer.toString("base64"),
      })),
    );
}

test("homepage drop opens Merge PDF with both original files ready", async ({
  page,
}) => {
  await page.goto("/");
  await dropOnHomepage(page, [
    {
      name: "first.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await createPdfBytes({ pageCount: 2 })),
    },
    {
      name: "second.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await createPdfBytes({ pageCount: 1 })),
    },
  ]);
  await expect(page).toHaveURL(/\/workspace#merge-pdf$/);
  await expect(page.getByText("2 files ready", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: "first.pdf" }),
  ).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: "second.pdf" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Merge PDFs", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your merged PDF is ready" }),
  ).toBeVisible();
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download merged PDF", exact: true })
    .click();
  const download = await downloading;
  const output = await PDFDocument.load(
    await readFile((await download.path())!),
  );
  expect(output.getPageCount()).toBe(3);
  await page.reload();
  await expect(
    page.getByRole("heading", { level: 1, name: "Merge PDF", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("2 files ready", { exact: true })).toHaveCount(0);
  await expect(page.getByText("first.pdf", { exact: true })).toHaveCount(0);
});

for (const [label, slug] of [
  ["Compress", "compress-pdf"],
  ["Split PDF", "split-pdf"],
  ["Protect & Lock", "password-protect-pdf"],
]) {
  test(`homepage selection opens ${label} with the chosen PDF`, async ({
    page,
  }) => {
    await page.goto("/");
    const selector = page.getByRole("group", {
      name: "Choose a tool for your files",
    });
    await selector.getByRole("button", { name: label, exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(
      selector.getByRole("button", { name: label, exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.locator("#drop-files input[type=file]").setInputFiles({
      name: "selected.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await createPdfBytes({ pageCount: 2 })),
    });
    await expect(page).toHaveURL(new RegExp(`/workspace#${slug}$`));
    await expect(page.getByText("1 file ready", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("listitem").filter({ hasText: "selected.pdf" }),
    ).toBeVisible();
  });
}

test("Images to PDF accepts and carries multiple images from the homepage", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("group", { name: "Choose a tool for your files" })
    .getByRole("button", { name: "Images to PDF", exact: true })
    .click();
  await expect(page.locator("#drop-files input[type=file]")).toHaveAttribute(
    "accept",
    /image\/png/,
  );
  await page.locator("#drop-files input[type=file]").setInputFiles([
    { name: "front.png", mimeType: "image/png", buffer: createPngBytes() },
    { name: "back.png", mimeType: "image/png", buffer: createPngBytes() },
  ]);
  await expect(page).toHaveURL(/\/workspace#images-to-pdf$/);
  await expect(page.getByText("2 files ready", { exact: true })).toBeVisible();
  const files = page
    .getByRole("listitem")
    .filter({ hasText: /front.png|back.png/ });
  await expect(files).toHaveCount(2);
  await expect(files.nth(0)).toContainText("front.png");
  await expect(files.nth(1)).toContainText("back.png");
});

test("mixed invalid files stay visible until the accepted files are confirmed", async ({
  page,
}) => {
  await page.goto("/");
  await dropOnHomepage(page, [
    {
      name: "valid.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await createPdfBytes()),
    },
    {
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("unsupported"),
    },
  ]);
  await expect(
    page.getByText("Some files could not be added", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("1 file ready", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await page
    .getByRole("button", { name: "Continue with 1 accepted file", exact: true })
    .click();
  await expect(page).toHaveURL(/\/workspace#merge-pdf$/);
  await expect(
    page.getByRole("listitem").filter({ hasText: "valid.pdf" }),
  ).toBeVisible();
  await expect(page.getByText("notes.txt", { exact: true })).toHaveCount(0);
});

test("single-file tools explain a multi-file drop without silently discarding files", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("group", { name: "Choose a tool for your files" })
    .getByRole("button", { name: "Split PDF", exact: true })
    .click();
  const bytes = Buffer.from(await createPdfBytes());
  await dropOnHomepage(page, [
    { name: "first.pdf", mimeType: "application/pdf", buffer: bytes },
    { name: "second.pdf", mimeType: "application/pdf", buffer: bytes },
  ]);
  await expect(
    page.getByText("This tool accepts one file at a time.", { exact: false }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("1 file ready", { exact: true })).toHaveCount(0);
});
