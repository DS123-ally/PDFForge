import type { APIResponse } from "@playwright/test";

import { expect, test, type Page } from "./local-test";

import { createPdfBytes } from "../fixtures/pdf";

test("privacy policy distinguishes local processing from optional AI chat", async ({
  page,
}) => {
  await page.goto("/privacy");

  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Your PDF files stay on this device",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "What we do not collect", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/indexeddb/i)).toBeVisible();
  await expect(
    page.getByText(
      "Analytics events, advertising identifiers, or error reports that contain file content.",
      { exact: true },
    ),
  ).toBeVisible();

  const aiDisclosure = page.locator("section").filter({
    has: page.getByRole("heading", {
      name: "Optional Chat with PDF",
      exact: true,
    }),
  });
  await expect(aiDisclosure).toBeVisible();
  await expect(
    aiDisclosure.getByRole("link", { name: "Chat with PDF", exact: true }),
  ).toHaveAttribute("href", "/ai-tools/chat-with-pdf");
  await expect(aiDisclosure).toContainText(
    "selected text excerpts, source filenames and page numbers, your question, recent chat turns, and the API key you entered pass through a PDFForge server request to your selected AI provider.",
  );
  await expect(aiDisclosure).toContainText(
    "The original PDF bytes are not sent.",
  );
  await expect(aiDisclosure).toContainText(
    "The application does not store or log these requests or answers.",
  );
  await expect(aiDisclosure).toContainText(
    "You can use Google Gemini, OpenAI, Anthropic, or a custom OpenAI-compatible endpoint at a public HTTPS address.",
  );
  await expect(aiDisclosure).toContainText(
    "Your connection stays in this tab unless you choose to remember this connection.",
  );
  await expect(aiDisclosure).toContainText(
    "That option stores the provider, model, custom endpoint when applicable, and API key unencrypted in browser localStorage until you remove the connection or clear browser data.",
  );
});

test("sends security headers and no document bytes on the network", async ({
  baseURL,
  page,
}) => {
  const leaked = listenForDocumentLeak(page, baseURL ?? page.url());
  const response = await page.goto("/workspace#merge-pdf");

  expect(response).not.toBeNull();
  const headers = response?.headers() ?? {};
  const csp = headers["content-security-policy"] ?? "";
  const scriptSrc = csp.match(/script-src ([^;]+)/i)?.[1] ?? "";
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("connect-src 'self'");
  expect(scriptSrc).toContain("'nonce-");
  expect(scriptSrc).toContain("'strict-dynamic'");
  expect(scriptSrc).not.toContain("'unsafe-inline'");
  expect(headers["x-frame-options"]?.toLowerCase()).toBe("deny");
  expect(headers["referrer-policy"]).toBe("no-referrer");
  expect(headers["x-content-type-options"]).toBe("nosniff");

  const firstPdf = await createPdfBytes({ pageCount: 1 });
  const secondPdf = await createPdfBytes({ pageCount: 2 });
  await page.locator("input[type='file']").setInputFiles([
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
  await expect(page.getByText("2 files ready")).toBeVisible();
  await page.getByRole("button", { name: "Merge PDFs" }).click();
  await expect(
    page.getByRole("heading", { name: "Your merged PDF is ready" }),
  ).toBeVisible();

  const persistence = await page.evaluate(async () => {
    const databases =
      "databases" in indexedDB ? await indexedDB.databases() : [];
    return {
      documentDatabases: databases
        .map((database) => database.name ?? "")
        .filter((name) => /pdf|document|file|password/i.test(name)),
      localKeys: Object.keys(localStorage).filter((key) =>
        /pdf|document|file|password|metadata/i.test(key),
      ),
    };
  });

  expect(leaked).toEqual([]);
  expect(persistence.documentDatabases).toEqual([]);
  expect(persistence.localKeys).toEqual([]);
});

test.describe("network-blocked processing", () => {
  test.use({ serviceWorkers: "block" });

  test("merges and downloads after required assets load without network access", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const scriptUrls = new Set<string>();
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (
        /^\/_next\/static\/chunks\/.*\.js$/.test(path) ||
        /^\/_next\/static\/media\/pdf\.worker\.min\.[^/]+\.mjs$/.test(path)
      ) {
        scriptUrls.add(request.url());
      }
    });
    await page.goto("/workspace#merge-pdf", { waitUntil: "domcontentloaded" });
    const firstPdf = await createPdfBytes({ pageCount: 1 });
    const secondPdf = await createPdfBytes({ pageCount: 2 });

    // Warm lazy chunks and workers before closing the network boundary.
    await page.locator("input[type='file']").setInputFiles([
      {
        buffer: Buffer.from(firstPdf),
        mimeType: "application/pdf",
        name: "warm-a.pdf",
      },
      {
        buffer: Buffer.from(secondPdf),
        mimeType: "application/pdf",
        name: "warm-b.pdf",
      },
    ]);
    await expect(page.getByText("2 files ready")).toBeVisible();
    await page.getByRole("button", { name: "Merge PDFs" }).click();
    await expect(
      page.getByRole("heading", { name: "Your merged PDF is ready" }),
    ).toBeVisible();
    // Keep the already-loaded worker alive while replacing the input files.
    await page.getByRole("button", { name: "Clear all" }).click();
    await expect(page.getByText("2 files ready")).toHaveCount(0);

    const cachedScripts = new Map<string, APIResponse>();
    for (const url of scriptUrls) {
      const response = await page.request.get(url);
      expect(response.ok()).toBe(true);
      cachedScripts.set(url, response);
    }
    expect(cachedScripts.size).toBeGreaterThan(0);

    const attemptedRequests: string[] = [];
    let servedCachedScripts = 0;
    await page.context().route("**/*", async (route) => {
      if (
        ["blob:", "data:"].includes(new URL(route.request().url()).protocol)
      ) {
        await route.continue();
        return;
      }
      const cachedScript = cachedScripts.get(route.request().url());
      if (route.request().method() === "GET" && cachedScript) {
        servedCachedScripts += 1;
        // Dedicated workers must retain the app's cross-origin isolation headers.
        await route.fulfill({ response: cachedScript });
        return;
      }
      attemptedRequests.push(
        `${route.request().method()} ${route.request().url()}`,
      );
      await route.abort("internetdisconnected");
    });
    await page.context().routeWebSocket("**/*", (socket) => {
      attemptedRequests.push(`WebSocket ${socket.url()}`);
      socket.close();
    });

    await page.locator("input[type='file']").setInputFiles([
      {
        buffer: Buffer.from(firstPdf),
        mimeType: "application/pdf",
        name: "offline-a.pdf",
      },
      {
        buffer: Buffer.from(secondPdf),
        mimeType: "application/pdf",
        name: "offline-b.pdf",
      },
    ]);
    await expect(page.getByText("2 files ready")).toBeVisible();
    await page.getByRole("button", { name: "Merge PDFs" }).click();
    await expect(
      page.getByRole("heading", { name: "Your merged PDF is ready" }),
    ).toBeVisible();

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download merged PDF" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe("offline-a-merged.pdf");
    expect(servedCachedScripts).toBeGreaterThan(0);
    expect(attemptedRequests).toEqual([]);
  });
});

function listenForDocumentLeak(page: Page, baseURL: string) {
  const leaked: string[] = [];
  const origin = new URL(baseURL).origin;

  page.on("request", (request) => {
    const url = new URL(request.url());
    const body = request.postData() ?? "";
    const isDocumentProtocol =
      url.protocol === "blob:" || url.protocol === "data:";

    if (request.method() !== "GET" && request.method() !== "HEAD") {
      leaked.push(`${request.method()} ${request.url()}`);
    }

    if (body.includes("%PDF") || url.pathname.toLowerCase().endsWith(".pdf")) {
      leaked.push(request.url());
    }

    if (!isDocumentProtocol && url.origin !== origin && url.origin !== "null") {
      leaked.push(`third-party ${request.url()}`);
    }

    if (/\/tools\/[a-z0-9-]+/i.test(url.pathname)) {
      leaked.push(`tool-path ${url.pathname}`);
    }
  });

  return leaked;
}
