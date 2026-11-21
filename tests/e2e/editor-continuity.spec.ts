import { readFile } from "node:fs/promises";
import { PDFDict, PDFDocument, PDFName } from "pdf-lib";

import { createFillablePdf } from "../fixtures/fillable-pdf";
import { createTextPdfBytes } from "../fixtures/pdf";
import { expect, test, type Page } from "./local-test";

test.describe.configure({ timeout: 90_000 });

async function upload(page: Page, name: string, bytes: Uint8Array) {
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name,
      mimeType: "application/pdf",
      buffer: Buffer.from(bytes),
    });
}

async function downloadPdf(page: Page) {
  const event = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF", exact: true }).click();
  return readFile((await (await event).path())!);
}

test("keeps or discards form edits on workspace links and browser Back", async ({
  page,
}) => {
  await page.goto("/workspace#compress-pdf");
  const rail = page.getByRole("navigation", {
    name: "Choose a workspace tool",
  });
  const fill = rail.locator('a[href$="#fill-pdf-forms"]');
  await fill.click();
  await upload(page, "application.pdf", await createFillablePdf());
  const name = page.getByLabel("Full name", { exact: true });
  await name.fill("Keep this answer");
  const prompt = page.getByRole("dialog", { name: "Discard unsaved edits?" });
  await rail.locator('a[href$="#annotate-pdf"]').click();
  await expect(prompt).toBeVisible();
  await expect(page).toHaveURL(/#fill-pdf-forms$/);
  await prompt.getByRole("button", { name: "Keep editing" }).click();
  await expect(name).toHaveValue("Keep this answer");

  await page.evaluate(() => history.back());
  await expect(prompt).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/#fill-pdf-forms$/);
  await expect(name).toHaveValue("Keep this answer");
  await page.evaluate(() => history.back());
  await prompt
    .getByRole("button", { name: "Discard edits and switch" })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Compress PDF",
  );
  await expect(page.getByText("1 file ready")).toHaveCount(0);
  await fill.click();
  await expect(name).toHaveCount(0);
  await upload(page, "application.pdf", await createFillablePdf());
  await name.fill("Reverted edit");
  await name.fill("Original name");
  await rail.locator('a[href$="#compress-pdf"]').click();
  await expect(page).toHaveURL(/#compress-pdf$/);
  await expect(prompt).toHaveCount(0);
});

test("compresses the latest saved form from the public editor", async ({
  page,
}) => {
  await page.goto("/tools/fill-pdf-forms");
  await upload(page, "application.pdf", await createFillablePdf());
  const name = page.getByLabel("Full name", { exact: true });
  const save = page.getByRole("button", {
    name: "Save filled PDF",
    exact: true,
  });
  const next = page.getByText("Continue with this PDF", { exact: true });
  await name.fill("First draft");
  await save.click();
  await expect(next).toBeVisible();
  await name.fill("Final reviewed name");
  await expect(next).toHaveCount(0);
  await save.click();
  await next.click();
  await page.getByRole("button", { name: "Compress PDF", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace#compress-pdf$/);
  await expect(
    page.getByText("application-filled.pdf", { exact: true }).first(),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Compress PDF", exact: true })
    .first()
    .click();
  const pdf = await PDFDocument.load(await downloadPdf(page));
  expect(pdf.getForm().getTextField("Full name").getText()).toBe(
    "Final reviewed name",
  );
});

test("keeps annotations on Forward and discards them on a second attempt", async ({
  page,
}) => {
  await page.goto("/workspace#annotate-pdf");
  const rail = page.getByRole("navigation", {
    name: "Choose a workspace tool",
  });
  await rail.locator('a[href$="#compress-pdf"]').click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Compress PDF",
  );
  await page.evaluate(() => history.back());
  await expect(page.getByLabel("Overlay type")).toBeVisible();
  await upload(page, "letter.pdf", await createTextPdfBytes("Letter"));
  await page.getByLabel("Overlay text", { exact: true }).fill("Approved");
  await page.getByRole("button", { name: "Add overlay", exact: true }).click();
  const prompt = page.getByRole("dialog", { name: "Discard unsaved edits?" });
  await page.evaluate(() => history.forward());
  await expect(prompt).toBeVisible();
  await prompt.getByRole("button", { name: "Keep editing" }).click();
  await expect(
    page.getByLabel("Document overlays").getByRole("listitem"),
  ).toHaveCount(1);
  await page.evaluate(() => history.forward());
  await expect(prompt).toBeVisible();
  await prompt
    .getByRole("button", { name: "Discard edits and switch" })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Compress PDF",
  );
  await expect(page.getByText("1 file ready")).toHaveCount(0);
});

test("keeps an unplaced signature and protects the signed copy", async ({
  page,
}) => {
  await page.goto("/workspace#annotate-pdf");
  await upload(
    page,
    "contract.pdf",
    await createTextPdfBytes("Contract terms"),
  );
  await page.getByLabel("Overlay type").selectOption("signature");
  await page.getByLabel("Signature name").fill("Test Signer");
  await expect(
    page.getByRole("button", { name: "Discard pending overlay" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() =>
      window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
    ),
  ).toBe(false);
  await expect(page.getByLabel("Signature name")).toHaveValue("Test Signer");
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Find a tool" });
  await palette.getByRole("combobox").fill("compress pdf");
  await palette.getByRole("combobox").press("Enter");
  const prompt = page.getByRole("dialog", { name: "Discard unsaved edits?" });
  await prompt.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByLabel("Signature name")).toHaveValue("Test Signer");
  await page.getByRole("button", { name: "Use typed signature" }).click();
  await page.getByRole("button", { name: "Add overlay", exact: true }).click();
  await page.getByRole("link", { name: "Workspace Hub" }).click();
  await prompt.getByRole("button", { name: "Keep editing" }).click();
  await expect(
    page.getByLabel("Document overlays").getByRole("listitem"),
  ).toHaveCount(1);
  await page.getByRole("button", { name: "Export annotated PDF" }).click();
  const next = page.getByText("Continue with this PDF", { exact: true });
  await expect(next).toBeVisible();
  await page
    .getByRole("button", { name: "Remove overlay 1", exact: true })
    .click();
  await expect(next).toHaveCount(0);
  await page.getByRole("link", { name: "Workspace Hub" }).click();
  await prompt.getByRole("button", { name: "Keep editing" }).click();
  await page.getByRole("button", { name: "Export annotated PDF" }).click();
  await expect(next).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(next).toHaveCount(0);
  await page.getByRole("button", { name: "Export annotated PDF" }).click();
  await expect(next).toBeVisible();
  await page.getByLabel("Overlay type").selectOption("text");
  await page.getByLabel("Overlay text", { exact: true }).fill("Unplaced note");
  await expect(next).toHaveCount(0);
  await page.getByRole("button", { name: "Discard pending overlay" }).click();
  await next.click();
  await page
    .getByRole("button", { name: "Password Protect PDF", exact: true })
    .click();
  await expect(page).toHaveURL(/#password-protect-pdf$/);
  await expect(
    page.getByText("contract-annotated.pdf", { exact: true }).first(),
  ).toBeVisible();
  await page.getByLabel("Open password").fill("test-pass-123");
  await page.getByLabel("Confirm password").fill("test-pass-123");
  await page
    .getByRole("button", { name: "Protect PDF", exact: true })
    .first()
    .click();
  const encrypted = await downloadPdf(page);
  await expect(PDFDocument.load(encrypted)).rejects.toThrow(/encrypted/i);
  await page.goto("/workspace#unlock-pdf");
  await upload(page, "protected.pdf", encrypted);
  await page.getByLabel("PDF password").fill("test-pass-123");
  await page
    .getByRole("button", { name: "Unlock PDF", exact: true })
    .first()
    .click();
  const unlocked = await PDFDocument.load(await downloadPdf(page));
  const images = unlocked
    .getPage(0)
    .node.Resources()
    ?.lookup(PDFName.of("XObject"), PDFDict);
  expect(images?.keys()).toHaveLength(1);
});
