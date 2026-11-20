import { describe, expect, it } from "vitest";
import office from "@/config/office-runtime.json";

import {
  isSensitiveDocumentRequest,
  shouldCacheResponse,
} from "@/lib/pwa/cache-policy";
import {
  getMemoryWarningMessage,
  shouldWarnForSelection,
} from "@/lib/performance/memory";
import { shouldReusePdfWorker } from "@/lib/workers/worker-lifecycle";

describe("PWA cache policy", () => {
  it("caches only the selected Office build assets when office preparation is requested", () => {
    const base = `/office-engine/${office.version}-${office.revision}/`;
    for (const file of office.assets) {
      const input = {
        method: "GET",
        url: base + file,
        contentType: "application/octet-stream",
      };
      expect(shouldCacheResponse(input)).toBe(false);
      expect(shouldCacheResponse({ ...input, offlineOffice: true })).toBe(true);
    }
    for (const path of [
      "unknown.gz",
      "worker.js?file=private",
      "soffice.wasm.gz#data",
    ]) {
      expect(
        shouldCacheResponse({
          method: "GET",
          url: base + path,
          offlineOffice: true,
        }),
      ).toBe(false);
    }
  });

  it("only opts into known OCR assets and rejects private or query-bearing cache entries", () => {
    expect(
      shouldCacheResponse({
        method: "GET",
        url: "/ocr/tesseract-core-lstm.wasm",
        offlineOcr: true,
        contentType: "application/octet-stream",
      }),
    ).toBe(true);
    expect(
      shouldCacheResponse({
        method: "GET",
        url: "/ocr/untrusted.gz",
        offlineOcr: true,
      }),
    ).toBe(false);
    expect(
      shouldCacheResponse({
        method: "GET",
        url: "/_next/static/app.js?filename=secret",
      }),
    ).toBe(false);
    expect(
      shouldCacheResponse({
        method: "GET",
        url: "/_next/static/app.js",
        cacheControl: "private, no-store",
      }),
    ).toBe(false);
  });
  it("never caches document uploads, PDFs, or ZIP files", () => {
    expect(
      isSensitiveDocumentRequest({
        method: "POST",
        url: "http://127.0.0.1/tools/merge-pdf",
      }),
    ).toBe(true);
    expect(
      shouldCacheResponse({
        contentType: "application/pdf",
        method: "GET",
        url: "http://127.0.0.1/output.pdf",
      }),
    ).toBe(false);
    expect(
      shouldCacheResponse({
        method: "GET",
        url: "http://127.0.0.1/ocr/eng.traineddata.gz",
      }),
    ).toBe(false);
  });

  it("allows the application shell and static Next assets", () => {
    expect(
      shouldCacheResponse({
        destination: "document",
        method: "GET",
        url: "http://127.0.0.1/offline",
      }),
    ).toBe(true);
    expect(
      shouldCacheResponse({
        method: "GET",
        url: "http://127.0.0.1/_next/static/chunks/app.js",
      }),
    ).toBe(true);
    expect(
      shouldCacheResponse({
        destination: "document",
        method: "GET",
        url: "http://127.0.0.1/tools/merge-pdf",
      }),
    ).toBe(false);
  });
});

describe("memory warnings", () => {
  it("warns for large selections", () => {
    expect(shouldWarnForSelection(80 * 1024 * 1024)).toBe(true);
    expect(getMemoryWarningMessage(80 * 1024 * 1024)).toMatch(/large/i);
    expect(shouldWarnForSelection(1024)).toBe(false);
  });
});

describe("worker reuse", () => {
  it("reuses workers except after password operations", () => {
    expect(shouldReusePdfWorker("merge")).toBe(true);
    expect(shouldReusePdfWorker("protect-pdf")).toBe(false);
    expect(shouldReusePdfWorker("unlock-pdf")).toBe(false);
    expect(
      shouldReusePdfWorker("recipe", {
        recipe: { steps: [{ id: "1", type: "merge-pdf" }] },
      }),
    ).toBe(true);
    expect(
      shouldReusePdfWorker("recipe", {
        recipe: { steps: [{ id: "1", type: "password-protect-pdf" }] },
      }),
    ).toBe(false);
  });
});
