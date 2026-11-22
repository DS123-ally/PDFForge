import { expect, test, type Page } from "./local-test";
import { PDFDocument, PDFName, StandardFonts } from "pdf-lib";
import JSZip from "jszip";

import { createPdfBytes } from "../fixtures/pdf";

test.describe.configure({ timeout: 60_000 });

for (const width of [375, 1440]) {
  test(`workflow editing fits the main area at ${width}px and keeps optional settings separate`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 950 });
    await page.goto("/workspace#private-recipes");
    const preview = page.getByRole("region", {
      name: "Document preview and results",
    });
    const editor = preview.getByRole("region", {
      name: "2. Build your workflow",
    });
    await expect(editor).toBeVisible();
    if (width === 1440)
      expect((await editor.boundingBox())!.width).toBeGreaterThan(500);
    await expect(
      page.getByLabel("Recipe name", { exact: true }),
    ).not.toBeVisible();

    await editor
      .getByRole("button", { name: "Use Number a packet", exact: true })
      .click();
    await editor.getByLabel("Step to add").selectOption("rotate-pdf");
    await editor.getByRole("button", { name: "Add step", exact: true }).click();
    await editor
      .getByRole("button", { name: "Move step 3 up", exact: true })
      .click();
    await expect(
      editor.getByRole("heading", { name: "2. Rotate pages", exact: true }),
    ).toBeVisible();
    await editor
      .getByRole("button", { name: "Remove step 2", exact: true })
      .click();
    await expect(
      editor.getByRole("heading", { name: "2. Add page numbers", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Run recipe", exact: true }),
    ).toBeDisabled();

    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await page.getByText("Save or import a workflow", { exact: true }).click();
    await expect(page.getByLabel("Recipe name", { exact: true })).toBeVisible();
    await expect(
      page.getByLabel("Import recipe JSON", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);

    await page
      .getByRole("button", { name: "Batch / separate outputs", exact: true })
      .click();
    await expect(
      editor.getByRole("button", { name: "Use Number a packet", exact: true }),
    ).toBeDisabled();
  });

  test(`shows how to fix a workflow before running it at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 950 });
    await page.goto("/tools/private-recipes#send-externally", {
      waitUntil: "domcontentloaded",
    });
    const password = page.getByLabel("Password (never saved)", { exact: true });
    await expect(password).toBeVisible();
    await page.locator("input[type='file'][accept*='.pdf']").setInputFiles({
      buffer: Buffer.from(await createPdfBytes({ pageCount: 1 })),
      mimeType: "application/pdf",
      name: "sample.pdf",
    });

    const run = page.getByRole("button", { name: "Run recipe", exact: true });
    const review = page.getByRole("button", { name: "Review step 5" });
    await expect(run).toBeDisabled();
    await expect(password).toHaveAccessibleDescription(/at least 8 characters/);
    await review.click();
    await expect(
      page.getByRole("heading", { name: "5. Password protect" }),
    ).toBeFocused();
    await expect(page).toHaveURL(/#send-externally$/);
    await password.fill("short");
    await expect(run).toBeDisabled();
    await password.fill("eight123");
    await expect(run).toBeEnabled();
    await expect(review).toHaveCount(0);

    await page.getByRole("button", { name: "Use Number a packet" }).click();
    await page
      .getByRole("button", { name: "Batch / separate outputs" })
      .click();
    const batch = page.getByRole("button", { name: "Run batch", exact: true });
    await expect(batch).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Review step 1" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Remove step 1", exact: true })
      .click();
    await expect(batch).toBeEnabled();
  });
}

test("checks rendered pages after recipe redaction", async ({ page }) => {
  const source = await PDFDocument.create();
  const font = await source.embedFont(StandardFonts.Helvetica);
  source.addPage([320, 420]).drawText("Contact jane.secret@example.com", {
    font,
    size: 16,
    x: 24,
    y: 360,
  });

  await page.goto("/workspace#private-recipes");
  await page.getByRole("button", { name: "Use Redact a copy" }).click();
  await page.locator("input[type='file'][accept*='.pdf']").setInputFiles({
    buffer: Buffer.from(await source.save()),
    mimeType: "application/pdf",
    name: "client.pdf",
  });
  await expect(page.getByText("1 file ready")).toBeVisible();
  await page.getByRole("button", { name: "Run recipe" }).click();
  await expect(page.getByText("Rendered output pages")).toBeVisible({
    timeout: 60_000,
  });

  const reportDownload = await downloadBytes(
    page,
    "Download check report JSON",
  );
  const report = JSON.parse(reportDownload.bytes.toString("utf8"));
  expect(report.checks).toContainEqual(
    expect.objectContaining({ id: "page-render", status: "passed" }),
  );
  expect(report.checks).toContainEqual(
    expect.objectContaining({ id: "rendered-text-removal", status: "passed" }),
  );
  expect(reportDownload.bytes.toString("utf8")).not.toContain(
    "jane.secret@example.com",
  );
});

test("previews and applies a local recipe import without automatic save or run", async ({
  page,
}) => {
  const recipe = {
    exportedAt: "2026-10-10T00:00:00.000Z",
    id: "import-source",
    name: "Clean client copy",
    schema: "forge.private-recipe.v1",
    steps: [
      { id: "clean", type: "remove-metadata" },
      {
        format: "page-of-total",
        id: "number",
        position: "bottom-right",
        startNumber: 1,
        type: "add-page-numbers",
      },
    ],
  };
  const jsonFile = {
    buffer: Buffer.from(JSON.stringify(recipe)),
    mimeType: "application/json",
    name: "clean-recipe.json",
  };

  await page.goto("/workspace#private-recipes");
  await page.getByText("Save or import a workflow", { exact: true }).click();
  await page.getByLabel("Import recipe JSON").setInputFiles({
    ...jsonFile,
    buffer: Buffer.from(JSON.stringify({ ...recipe, schema: "v2" })),
  });
  await expect(page.getByText(/unsupported recipe version/i)).toBeVisible();

  await page.getByLabel("Import recipe JSON").setInputFiles(jsonFile);
  await expect(
    page.getByRole("heading", { name: "Review imported recipe" }),
  ).toBeVisible();
  await expect(page.getByText("No steps yet.")).toBeVisible();
  await page.getByRole("button", { name: "Cancel import" }).click();
  await expect(page.getByText("No steps yet.")).toBeVisible();

  await page.getByLabel("Import recipe JSON").setInputFiles(jsonFile);
  await page.getByRole("button", { name: "Apply imported recipe" }).click();
  await expect(
    page.getByRole("heading", { name: "1. Strip metadata" }),
  ).toBeVisible();
  await expect(page.getByLabel("Recipe name")).toHaveValue("Clean client copy");
  expect(
    await page.evaluate(() => localStorage.getItem("forge.private-recipes.v1")),
  ).toBeNull();

  const source = await PDFDocument.create();
  source.addPage([320, 420]);
  source.setTitle("Private title");
  source.catalog.set(
    PDFName.of("Metadata"),
    source.context.register(
      source.context.stream("<x:xmpmeta>Private XMP</x:xmpmeta>", {}),
    ),
  );
  await page.locator("input[type='file'][accept*='.pdf']").setInputFiles({
    buffer: Buffer.from(await source.save()),
    mimeType: "application/pdf",
    name: "client.pdf",
  });
  await expect(page.getByText("1 file ready")).toBeVisible();
  await page.getByRole("button", { name: "Run recipe" }).click();
  await expect(
    page.getByRole("heading", { name: "Your recipe PDF is ready" }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(
    page
      .getByText("Requested metadata removal")
      .locator("..")
      .getByText("Passed"),
  ).toBeVisible();
});

test("chains merge and page numbers, then saves settings without the PDF", async ({
  page,
}) => {
  const leakedRequests: string[] = [];
  const firstPdf = await createPdfBytes({ pageCount: 1 });
  const secondPdf = await createPdfBytes({ pageCount: 2 });

  page.on("request", (request) => {
    const body = request.postData() ?? "";

    if (request.method() === "POST" || body.includes("%PDF")) {
      leakedRequests.push(`${request.method()} ${request.url()}`);
    }
  });

  await page.goto("/workspace#private-recipes");
  await page.locator("input[type='file'][accept*='.pdf']").setInputFiles([
    {
      buffer: Buffer.from(firstPdf),
      mimeType: "application/pdf",
      name: "first.pdf",
    },
    {
      buffer: Buffer.from(secondPdf),
      mimeType: "application/pdf",
      name: "second.pdf",
    },
  ]);
  await expect(page.getByText("2 files ready")).toBeVisible({
    timeout: 15_000,
  });

  await page.getByRole("button", { name: "Add step" }).click();
  await page.getByLabel("Step to add").selectOption("add-page-numbers");
  await page.getByRole("button", { name: "Add step" }).click();
  await page.getByRole("button", { name: "Run recipe" }).click();
  await expect(
    page.getByRole("heading", { name: "Your recipe PDF is ready" }),
  ).toBeVisible({ timeout: 30_000 });

  const download = await downloadBytes(page, "Download PDF");
  const output = await PDFDocument.load(download.bytes);

  expect(download.filename).toBe("first-recipe.pdf");
  expect(output.getPageCount()).toBe(3);
  const reportDownload = await downloadBytes(
    page,
    "Download check report JSON",
  );
  const report = JSON.parse(reportDownload.bytes.toString("utf8"));
  expect(report.operations).toEqual(["merge-pdf", "add-page-numbers"]);
  expect(report.checks).toContainEqual(
    expect.objectContaining({ id: "page-count", status: "passed" }),
  );
  expect(reportDownload.bytes.toString("utf8")).not.toContain("first.pdf");

  await page.getByText("Save or import a workflow", { exact: true }).click();
  await page.getByLabel("Save recipe settings on this device").check();
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(
    page.getByRole("button", { name: "Load", exact: true }),
  ).toBeVisible();

  const persisted = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) =>
      name.includes("private-recipes"),
    );
    const raw = key ? localStorage.getItem(key) : null;

    return {
      key,
      raw,
      matchingDocumentKeys: Object.keys(localStorage).filter((name) =>
        /pdf|document|file|password|metadata/i.test(name),
      ),
    };
  });

  expect(persisted.key).toBe("forge.private-recipes.v1");
  expect(persisted.matchingDocumentKeys).toEqual([]);
  expect(persisted.raw).toContain("add-page-numbers");
  expect(persisted.raw).not.toContain("%PDF");
  expect(persisted.raw).not.toMatch(/"password"\s*:\s*"/);
  expect(leakedRequests).toEqual([]);
});

test("runs a recipe separately for each PDF and downloads a ZIP of checked outputs", async ({
  page,
}) => {
  const firstPdf = await createPdfBytes({ pageCount: 1 });
  const secondPdf = await createPdfBytes({ pageCount: 2 });
  await page.goto("/workspace#private-recipes");
  await page.getByRole("button", { name: "Batch / separate outputs" }).click();
  await page.locator("input[type='file'][accept*='.pdf']").setInputFiles([
    {
      buffer: Buffer.from(firstPdf),
      mimeType: "application/pdf",
      name: "first.pdf",
    },
    {
      buffer: Buffer.from(secondPdf),
      mimeType: "application/pdf",
      name: "second.pdf",
    },
  ]);
  await expect(page.getByText("2 files ready")).toBeVisible({
    timeout: 15_000,
  });
  await page.getByLabel("Step to add").selectOption("add-page-numbers");
  await page.getByRole("button", { name: "Add step" }).click();
  await page.getByRole("button", { name: "Run batch" }).first().click();
  await expect(page.getByText("2 of 2 ready")).toBeVisible({ timeout: 45_000 });

  const download = await downloadBytes(
    page,
    "Download 2 successful PDFs as ZIP",
  );
  expect(download.filename).toBe("pdfforge-batch-recipes.zip");
  const zip = await JSZip.loadAsync(download.bytes);
  const first = await PDFDocument.load(
    await zip.file("first-recipe.pdf")!.async("uint8array"),
  );
  const second = await PDFDocument.load(
    await zip.file("second-recipe.pdf")!.async("uint8array"),
  );
  expect(first.getPageCount()).toBe(1);
  expect(second.getPageCount()).toBe(2);
  const report = JSON.parse(
    await zip.file("checks/first-recipe.json")!.async("string"),
  );
  expect(report.checks).toContainEqual(
    expect.objectContaining({ id: "page-count", status: "passed" }),
  );
  expect(JSON.stringify(report)).not.toContain("first.pdf");
});

test("selects PDFs recursively from a folder and keeps duplicate filenames separate", async ({
  page,
}) => {
  const pdf = Array.from(await createPdfBytes({ pageCount: 1 }));
  await page.addInitScript((bytes) => {
    const makeFile = () => ({
      kind: "file",
      name: "same.pdf",
      async getFile() {
        return new File([new Uint8Array(bytes)], "same.pdf", {
          type: "application/pdf",
          lastModified: 123,
        });
      },
    });
    const makeDirectory = (name: string) => ({
      kind: "directory",
      name,
      async *values() {
        yield makeFile();
      },
    });
    Object.defineProperty(window, "showDirectoryPicker", {
      configurable: true,
      value: async () => ({
        kind: "directory",
        name: "samples",
        async *values() {
          yield makeDirectory("a");
          yield makeDirectory("b");
        },
      }),
    });
  }, pdf);
  await page.goto("/workspace#private-recipes");
  await page.getByRole("button", { name: "Batch / separate outputs" }).click();
  await page
    .getByRole("button", { name: "Choose folder", exact: true })
    .click();
  await expect(page.getByText("2 files ready")).toBeVisible({
    timeout: 15_000,
  });
  await page.getByLabel("Step to add").selectOption("add-page-numbers");
  await page.getByRole("button", { name: "Add step" }).click();
  await page.getByRole("button", { name: "Run batch" }).first().click();
  await expect(page.getByText("2 of 2 ready")).toBeVisible({ timeout: 45_000 });
  const download = await downloadBytes(
    page,
    "Download 2 successful PDFs as ZIP",
  );
  const zip = await JSZip.loadAsync(download.bytes);
  expect(zip.file("same-recipe.pdf")).not.toBeNull();
  expect(zip.file("same-recipe-2.pdf")).not.toBeNull();
});

test("keeps successful PDFs when another batch item fails and retries only unfinished files", async ({
  page,
}) => {
  const onePage = await createPdfBytes({ pageCount: 1 });
  const twoPages = await createPdfBytes({ pageCount: 2 });
  await page.goto("/workspace#private-recipes");
  await page.getByRole("button", { name: "Batch / separate outputs" }).click();
  await page.locator("input[type='file'][accept*='.pdf']").setInputFiles([
    {
      buffer: Buffer.from(onePage),
      mimeType: "application/pdf",
      name: "short.pdf",
    },
    {
      buffer: Buffer.from(twoPages),
      mimeType: "application/pdf",
      name: "long.pdf",
    },
  ]);
  await expect(page.getByText("2 files ready")).toBeVisible({
    timeout: 15_000,
  });
  await page.getByLabel("Step to add").selectOption("rotate-pdf");
  await page.getByRole("button", { name: "Add step" }).click();
  const pages = page.getByRole("textbox", { name: "Pages" });
  await pages.fill("1-3, 3");
  await expect(pages).toHaveAccessibleDescription(
    "Page ranges cannot overlap.",
  );
  await expect(page.getByRole("button", { name: "Run batch" })).toBeDisabled();
  await pages.fill("2");
  await page.getByRole("button", { name: "Run batch" }).first().click();
  await expect(page.getByText("1 of 2 ready")).toBeVisible({ timeout: 45_000 });
  await expect(
    page.getByRole("button", { name: "Retry failed or unfinished (1)" }),
  ).toBeVisible();
  const download = await downloadBytes(
    page,
    "Download 1 successful PDF as ZIP",
  );
  const zip = await JSZip.loadAsync(download.bytes);
  expect(zip.file("long-recipe.pdf")).not.toBeNull();
  expect(zip.file("short-recipe.pdf")).toBeNull();
  await page
    .getByRole("button", { name: "Retry failed or unfinished (1)" })
    .click();
  await expect(page.getByText("1 of 2 ready")).toBeVisible({ timeout: 45_000 });
  await expect(
    page.getByRole("button", { name: "Retry failed or unfinished (1)" }),
  ).toBeVisible();
});

async function downloadBytes(page: Page, buttonName: string) {
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: buttonName }).click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];

  expect(stream).not.toBeNull();

  for await (const chunk of stream!) {
    chunks.push(Buffer.from(chunk));
  }

  return {
    bytes: Buffer.concat(chunks),
    filename: download.suggestedFilename(),
  };
}
