import { expect, test } from "./local-test";

const pages = [
  ["/tools/word-to-pdf", "Page fidelity"],
  ["/tools/excel-to-pdf", "Workbook print layout"],
  ["/tools/powerpoint-to-pdf", "Slide layout"],
  ["/tools/markdown-to-pdf", "Text fidelity"],
  ["/tools/csv-to-pdf", "Table fidelity"],
];

for (const [path, label] of pages) {
  test(`${path} shows its fidelity before a local PDF is created`, async ({
    page,
  }) => {
    await page.goto(path);
    await expect(
      page.getByRole("button", { name: "Find a tool", exact: true }),
    ).toBeEnabled();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Fidelity", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: label, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Create PDF" }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Create PDF" }).first(),
    ).toBeDisabled();
  });
}
