import { test, expect } from "./local-test";
import { readFile, writeFile } from "node:fs/promises";
import {
  PDFDocument,
  PDFArray,
  PDFRawStream,
  decodePDFRawStream,
} from "pdf-lib";
import { createAdvancedForm, createXfaForm } from "../fixtures/advanced-form";
import { createPdfBytes } from "../fixtures/pdf";

test("fills multilingual answers, radio buttons, list boxes, and masked passwords", async ({
  page,
}, testInfo) => {
  await page.goto("/workspace#fill-pdf-forms");
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "advanced.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await createAdvancedForm()),
    });
  await page.getByLabel("Full name", { exact: true }).fill("नमस्ते दुनिया");
  await page.getByLabel("Notes", { exact: true }).fill("Καλημέρα Привет");
  await page.getByRole("radio", { name: "Urgent", exact: true }).check();
  await page
    .getByLabel("Languages", { exact: true })
    .selectOption([{ label: "Hindi" }, { label: "Greek" }]);
  await page.getByLabel("Access code", { exact: true }).fill("Secret123");
  await expect(page.getByLabel("Access code", { exact: true })).toHaveAttribute(
    "type",
    "password",
  );
  await page
    .getByRole("button", { name: "Save filled PDF", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Download filled PDF", exact: true }),
  ).toBeVisible({ timeout: 30000 });
  await expect(page.getByLabel("Rendered PDF page 1")).toBeVisible();
  await expect(page.getByText("Rendering page", { exact: true })).toHaveCount(
    0,
  );
  const pixels = await page
    .getByLabel("Rendered PDF page 1")
    .evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL("image/png"));
  await writeFile(
    testInfo.outputPath("filled-form.png"),
    Buffer.from(pixels.split(",")[1], "base64"),
  );
  const event = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download filled PDF", exact: true })
    .click();
  const download = await event;
  const form = (
    await PDFDocument.load(await readFile((await download.path())!))
  ).getForm();
  expect(form.getTextField("Full name").getText()).toBe("नमस्ते दुनिया");
  expect(form.getRadioGroup("Priority").getSelected()).toBe("Urgent");
  expect(form.getOptionList("Languages").getSelected()).toEqual([
    "Hindi",
    "Greek",
  ]);
  expect(form.getTextField("Access code").getText()).toBe("Secret123");
});

test("fills a flat form without another upload", async ({ page }) => {
  await page.goto("/workspace#fill-pdf-forms");
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "flat.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await createPdfBytes()),
    });
  await page.getByRole("button", { name: "Fill flat or scanned form" }).click();
  await page.getByLabel("Overlay text", { exact: true }).fill("Form answer");
  await page.getByRole("button", { name: "Add overlay", exact: true }).click();
  await page.getByRole("button", { name: "Back to form fields" }).click();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await page.getByRole("button", { name: "Export annotated PDF" }).click();
  await expect(
    page.getByRole("heading", { name: "Annotated PDF ready" }),
  ).toBeVisible();
});

test("edits and reopens XFA data without removing its template", async ({
  page,
}) => {
  await page.goto("/workspace#fill-pdf-forms");
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "xfa.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await createXfaForm()),
    });
  const answer = page.locator(".xfaLayer").getByRole("textbox").first();
  await expect(answer).toHaveValue("Original XFA");
  await answer.fill("Filled XFA answer");
  await page.getByRole("link", { name: "Workspace Hub" }).click();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await expect(answer).toHaveValue("Filled XFA answer");
  await page
    .getByRole("button", { name: "Save filled XFA PDF", exact: true })
    .click();
  const event = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download filled XFA PDF", exact: true })
    .click();
  const download = await event;
  const bytes = await readFile((await download.path())!);
  const pdf = await PDFDocument.load(bytes);
  const xfa = pdf.catalog
    .AcroForm()!
    .lookupMaybe((await import("pdf-lib")).PDFName.of("XFA"), PDFArray)!;
  let datasets = "";
  for (let index = 0; index < xfa.size(); index += 2) {
    if (xfa.lookup(index)?.toString() === "(datasets)")
      datasets = new TextDecoder().decode(
        decodePDFRawStream(xfa.lookup(index + 1, PDFRawStream)).decode(),
      );
  }
  expect(datasets).toContain("Filled XFA answer");
  await expect(
    page.getByText("Continue with this PDF", { exact: true }),
  ).toBeVisible();
  await answer.fill("Changed after save");
  await expect(
    page.getByText("Continue with this PDF", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Download filled XFA PDF", exact: true }),
  ).toHaveCount(0);
  await page.locator("input[type=file]").first().setInputFiles({
    name: "reopened.pdf",
    mimeType: "application/pdf",
    buffer: bytes,
  });
  await expect(
    page.locator(".xfaLayer").getByRole("textbox").first(),
  ).toHaveValue("Filled XFA answer");
});
