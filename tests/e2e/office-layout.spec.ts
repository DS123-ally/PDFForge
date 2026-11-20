import { readFile } from "node:fs/promises";
import path from "node:path";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { expect, test, type Page } from "./local-test";

test.describe.configure({ timeout: 160_000 });

async function convert(
  page: Page,
  slug: string,
  fixture: string,
  originalFont?: string,
) {
  const engineRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/office-engine/"))
      engineRequests.push(request.url());
  });
  await page.goto("/tools/" + slug);
  await expect(
    page.getByRole("radio", { name: "Preserve document layout" }),
  ).toBeChecked();
  await page
    .locator("input[type=file]")
    .setInputFiles(path.join("tests", "fixtures", "office", fixture));
  await expect(page.getByText("1 file ready")).toBeVisible();
  if (fixture === "briefing.pptx" || fixture === "sales.xlsx") {
    await expect(
      page
        .getByRole("list", { name: "Missing font families" })
        .getByText("Calibri", { exact: true }),
    ).toBeVisible();
  }
  if (originalFont) {
    const missing = page.getByRole("list", { name: "Missing font families" });
    await expect(missing.getByText("Geist", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Use my document fonts" }).click();
    await page.locator("input[accept*='.ttf']").setInputFiles(originalFont);
    await expect(
      page.getByRole("button", { name: "Create PDF" }).first(),
    ).toBeEnabled();
    await expect(missing.getByText("Geist", { exact: true })).toHaveCount(0);
  }
  expect(engineRequests).toEqual([]);
  await page.getByRole("button", { name: "Create PDF" }).first().click();
  const result = page.getByRole("heading", {
    name: /Your PDF is ready|Conversion failed/,
  });
  await expect(result).toBeVisible({ timeout: 120_000 });
  await expect(result).toHaveText("Your PDF is ready");
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  const download = await pending;
  const bytes = await readFile((await download.path())!);
  return getDocument({ data: new Uint8Array(bytes), useSystemFonts: false })
    .promise;
}

type Pdf = Awaited<ReturnType<typeof convert>>;

test("updates missing fonts as files are added, removed or renamed without starting the Office engine", async ({
  page,
}) => {
  const engineRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/office-engine/"))
      engineRequests.push(request.url());
  });
  await page.goto("/workspace#word-to-pdf");
  await page
    .locator("input[accept*='.docx']")
    .setInputFiles("tests/fixtures/office/report.docx");
  const missing = page.getByRole("list", { name: "Missing font families" });
  const geist = missing.getByText("Geist", { exact: true });
  await expect(geist).toBeVisible();
  await page.getByRole("button", { name: "Add missing fonts" }).click();
  const picker = page.locator("input[accept*='.ttf']");
  await expect(picker).toBeFocused();
  const create = page.getByRole("button", { name: "Create PDF" }).first();
  await picker.setInputFiles({
    name: "Geist.ttf",
    mimeType: "font/ttf",
    buffer: await readFile("public/form-fonts/NotoSans-Regular.ttf"),
  });
  await expect(create).toBeEnabled();
  await expect(geist).toBeVisible();
  await picker.setInputFiles({
    name: "renamed.ttf",
    mimeType: "font/ttf",
    buffer: await readFile(
      "node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf",
    ),
  });
  await expect(create).toBeEnabled();
  await expect(geist).toHaveCount(0);
  await page.getByRole("button", { name: "Remove renamed.ttf" }).click();
  await expect(geist).toBeVisible();
  await page.getByRole("radio", { name: "Lightweight conversion" }).check();
  await expect(missing).toHaveCount(0);
  await page.getByRole("radio", { name: "Preserve document layout" }).check();
  await expect(geist).toBeVisible();
  expect(engineRequests).toEqual([]);
});

async function inspect(pdf: Pdf, index: number) {
  const page = await pdf.getPage(index);
  const content = await page.getTextContent();
  const items = content.items.flatMap((item) => ("str" in item ? [item] : []));
  const ops = await page.getOperatorList();
  const images = ops.fnArray.filter(
    (op) => op === OPS.paintImageXObject || op === OPS.paintInlineImageXObject,
  );
  return {
    text: items.map((item) => item.str).join(" "),
    items,
    images,
    size: page.getViewport({ scale: 1 }),
  };
}

test("Word prints selectable styled text, pictures and repeating page furniture", async ({
  page,
}) => {
  const pdf = await convert(
    page,
    "word-to-pdf",
    "report.docx",
    "node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf",
  );
  try {
    expect(pdf.numPages).toBe(2);
    const one = await inspect(pdf, 1);
    const two = await inspect(pdf, 2);
    for (const output of [one, two]) {
      const header = output.items.find((item) =>
        item.str.includes("Operations header"),
      );
      const footer = output.items.find((item) =>
        item.str.includes("Internal footer"),
      );
      expect(header?.transform[5]).toBeGreaterThan(700);
      expect(footer?.transform[5]).toBeLessThan(72);
      expect(footer?.transform[4]).toBeGreaterThan(360);
      expect(output.size.width).toBeCloseTo(612, 0);
      expect(output.size.height).toBeCloseTo(792, 0);
    }
    const title = one.items.find((item) =>
      item.str.includes("Quarterly summary"),
    )!;
    expect(title.transform[4] + title.width / 2).toBeCloseTo(306, -1);
    expect(
      one.items.find((item) => item.str.includes("Prepared locally"))?.fontName,
    ).not.toBe(title.fontName);
    expect(one.images.length).toBeGreaterThan(0);
    expect(one.text).toContain("Original typeface");
    const exported = Buffer.from(await pdf.getData()).toString("latin1");
    const fontNames = Array.from(
      exported.matchAll(/\/BaseFont\s*\/([^\s/]+)/g),
      (entry) => entry[1],
    ).join(" ");
    expect(fontNames).toMatch(/Geist/i);
    expect(fontNames).toMatch(/Bold/i);
    expect(fontNames).toMatch(/Italic|Oblique/i);
    expect(two.text).toContain("Second page body");
  } finally {
    await pdf.loadingTask.destroy();
  }
});

test("PowerPoint keeps slide proportions, positioned text, shapes and an image-only slide", async ({
  page,
}) => {
  const pdf = await convert(page, "powerpoint-to-pdf", "briefing.pptx");
  try {
    expect(pdf.numPages).toBe(2);
    const first = await inspect(pdf, 1);
    expect(first.size.width / first.size.height).toBeCloseTo(16 / 9, 2);
    expect(
      first.items.find((item) => item.str.includes("Positioned title"))
        ?.transform[4],
    ).toBeGreaterThan(first.size.width / 2);
    expect(first.text).toContain("Slide footer");
    expect((await inspect(pdf, 2)).images.length).toBeGreaterThan(0);
    await expectCanvasColor(page, 1, 0.15, 0.22, "green");
    await page.getByRole("button", { name: "Next page" }).click();
    await expectCanvasColor(page, 2, 0.38, 0.44, "red");
    await expectCanvasColor(page, 2, 0.62, 0.44, "blue");
  } finally {
    await pdf.loadingTask.destroy();
  }
});

async function expectCanvasColor(
  page: Page,
  number: number,
  x: number,
  y: number,
  color: "red" | "green" | "blue",
) {
  await expect
    .poll(() =>
      page.getByLabel("Rendered PDF page " + number).evaluate(
        (element, position) => {
          const canvas = element as HTMLCanvasElement;
          const context = canvas.getContext("2d");
          if (!context || !canvas.width || !canvas.height) return false;
          const [r, g, b] = context.getImageData(
            Math.floor(position.x * canvas.width),
            Math.floor(position.y * canvas.height),
            1,
            1,
          ).data;
          if (position.color === "red") return r > 160 && g < 100 && b < 110;
          if (position.color === "blue") return b > 120 && r < 100 && g < 110;
          return g > 110 && r < 100 && b < 120;
        },
        { x, y, color },
      ),
    )
    .toBe(true);
}

test("Excel prints charts, pictures, formula and date formatting inside its saved print area", async ({
  page,
}) => {
  const pdf = await convert(page, "excel-to-pdf", "sales.xlsx");
  try {
    expect(pdf.numPages).toBe(1);
    const sheet = await inspect(pdf, 1);
    expect(sheet.size.width).toBeGreaterThan(sheet.size.height);
    for (const expected of [
      "Sales summary",
      "Regional sales",
      "$325.00",
      "2024-11-20",
      "Sales header",
      "Sales footer",
    ])
      expect(sheet.text).toContain(expected);
    expect(sheet.text).not.toMatch(/OUTSIDE PRINT AREA|HIDDEN SHEET/);
    expect(sheet.images.length).toBeGreaterThan(0);
  } finally {
    await pdf.loadingTask.destroy();
  }
});

test("Excel prints every row of a multi-page ledger and repeats its saved column headings", async ({
  page,
}) => {
  const pdf = await convert(page, "excel-to-pdf", "ledger.xlsx");
  try {
    expect(pdf.numPages).toBeGreaterThan(3);
    const references: string[] = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const sheet = await inspect(pdf, number);
      expect(sheet.text).toContain("Reference");
      references.push(...(sheet.text.match(/Line-\d{3}/g) ?? []));
    }
    expect(references).toEqual(
      Array.from(
        { length: 360 },
        (_, index) => "Line-" + String(index + 1).padStart(3, "0"),
      ),
    );
  } finally {
    await pdf.loadingTask.destroy();
  }
});

test("offers lightweight conversion when the browser cannot run the layout engine", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "crossOriginIsolated", { value: false }),
  );
  await page.goto("/tools/powerpoint-to-pdf");
  await page
    .locator("input[type=file]")
    .setInputFiles("tests/fixtures/office/briefing.pptx");
  await expect(page.getByText("1 file ready")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Create PDF" }).first(),
  ).toBeDisabled();
  await page.getByRole("radio", { name: "Lightweight conversion" }).check();
  await expect(
    page.getByRole("heading", { name: "Slide text only" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Create PDF" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Your PDF is ready" }),
  ).toBeVisible();
});

test("cancels a layout job and can export the same file again", async ({
  page,
}) => {
  await page.goto("/tools/powerpoint-to-pdf");
  await page
    .locator("input[type=file]")
    .setInputFiles("tests/fixtures/office/briefing.pptx");
  const engine = page.waitForEvent("worker", {
    predicate: (worker) =>
      worker.url().endsWith("/worker.js") &&
      worker.url().includes("/office-engine/"),
  });
  const create = page.getByRole("button", { name: "Create PDF" }).first();
  await create.click();
  await engine;
  await page.getByRole("button", { name: "Cancel local job" }).click();
  await expect(page.getByText(/Local job cancelled/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Download PDF" })).toHaveCount(
    0,
  );
  await create.click();
  await expect(
    page.getByRole("heading", { name: "Your PDF is ready" }),
  ).toBeVisible({ timeout: 90_000 });
});

test("rejects an invalid original font before loading the Office engine", async ({
  page,
}) => {
  const engineRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/office-engine/"))
      engineRequests.push(request.url());
  });
  await page.goto("/tools/word-to-pdf");
  await page
    .locator("input[type=file]")
    .setInputFiles("tests/fixtures/office/report.docx");
  await page.getByRole("button", { name: "Use my document fonts" }).click();
  await page.locator("input[accept*='.ttf']").setInputFiles({
    name: "invalid.ttf",
    mimeType: "font/ttf",
    buffer: Buffer.from("invalid font"),
  });
  const create = page.getByRole("button", { name: "Create PDF" }).first();
  await expect(
    page.getByRole("alert").filter({ hasText: /TrueType/ }),
  ).toBeVisible();
  await expect(create).toBeDisabled();
  await expect(page.getByRole("button", { name: "Download PDF" })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Remove invalid.ttf" }).click();
  await expect(create).toBeEnabled();
  expect(engineRequests).toEqual([]);
});
