import { readFileSync } from "node:fs";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

// Exercise the shipped worker, not a separate approximation of its cache rules.
const worker = vm.createContext({
  self: {
    addEventListener: () => undefined,
    location: { origin: "https://example.test" },
  },
  URL,
});
vm.runInContext(readFileSync("public/sw.js", "utf8"), worker);

describe("shipped service worker cache boundary", () => {
  it("rejects payloads, arbitrary paths, external URLs and query-bearing requests", () => {
    for (const url of [
      "/private.pdf",
      "/output.zip",
      "/api/upload",
      "/workspace?password=secret",
      "/_next/static/app.js?secret=value",
      "https://other.test/_next/static/app.js",
      "/ocr/not-a-language.gz",
    ]) {
      expect(
        vm.runInContext(
          `shouldHandleRequest({ method: "GET", mode: "cors", url: ${JSON.stringify(new URL(url, "https://example.test").href)} })`,
          worker,
        ),
      ).toBe(false);
    }
    expect(
      vm.runInContext(
        'shouldHandleRequest({ method: "POST", url: "https://example.test/_next/static/app.js" })',
        worker,
      ),
    ).toBe(false);
  });

  it("only accepts build manifest entries inside approved app and OCR paths", () => {
    const asset = {
      bytes: 1,
      sha256: "a".repeat(64),
      url: "/ocr/eng.traineddata.gz",
    };
    for (const url of [
      "/private.pdf",
      "https://other.test/ocr/eng.traineddata.gz",
      "/ocr/eng.traineddata.gz?password=secret",
    ]) {
      expect(
        vm.runInContext(
          `validAsset(${JSON.stringify({ ...asset, url })}, "ocr")`,
          worker,
        ),
      ).toBe(false);
    }
    expect(
      vm.runInContext(`validAsset(${JSON.stringify(asset)}, "ocr")`, worker),
    ).toBe(true);
    expect(
      vm.runInContext(`validAsset(${JSON.stringify(asset)}, "app")`, worker),
    ).toBe(false);
    expect(
      vm.runInContext(
        `validAsset(${JSON.stringify({ ...asset, url: "/pwa-install-capture.js" })}, "app")`,
        worker,
      ),
    ).toBe(true);
    expect(
      vm.runInContext(
        'shouldHandleRequest({ method: "GET", mode: "cors", url: "https://example.test/pwa-install-capture.js" })',
        worker,
      ),
    ).toBe(true);
  });
});
