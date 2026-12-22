import { createSignedPdfFixture } from "../fixtures/signed-pdf";
import { expect, test } from "./local-test";

test("verifies a signed PDF in the browser without uploading it", async ({
  page,
}) => {
  const bytes = await createSignedPdfFixture();
  await page.goto("/workspace#verify-pdf-signature");
  await page
    .getByRole("heading", { level: 1, name: "Verify PDF Signature" })
    .waitFor();
  await expect(async () => {
    await page
      .locator('input[type="file"]')
      .first()
      .setInputFiles({
        name: "signed-fixture.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from(bytes),
      });
    await expect(
      page.getByRole("button", { name: "Verify signatures", exact: true }),
    ).toBeEnabled({ timeout: 5000 });
  }).toPass({ timeout: 30000 });
  await page
    .getByRole("button", { name: "Verify signatures", exact: true })
    .click();
  const results = page.getByRole("region", {
    name: "Signature verification results",
  });
  await expect(
    results.getByText("Signed bytes verified", { exact: true }),
  ).toBeVisible();
  await expect(
    results.getByText("CN=PDFForge test signer", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    results.getByText(/Certificate trust, revocation/),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download report (JSON)" }).click();
  expect((await download).suggestedFilename()).toBe(
    "signature-verification.json",
  );
});
