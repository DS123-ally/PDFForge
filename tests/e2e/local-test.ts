import { readFile } from "node:fs/promises";
import { test as base, expect } from "@playwright/test";

export { expect } from "@playwright/test";
export type { Page } from "@playwright/test";

// Automatically audit every browser test, including worker and service-worker
// requests surfaced by the browser context. Never print request payloads/URLs.
export const test = base.extend<{ localNetworkAudit: void }>({
  localNetworkAudit: [
    async ({ context, baseURL, browserName }, use) => {
      const origin = new URL(baseURL!).origin;
      const manifest = JSON.parse(
        await readFile("public/offline-assets.json", "utf8"),
      );
      const assetPaths = new Set<string>(
        [...manifest.app, ...manifest.ocr, ...manifest.office].map(
          (entry: { url: string }) => decodeURIComponent(entry.url),
        ),
      );
      const violations: string[] = [];
      const frameworkRequests = new Set<string>(
        manifest.frameworkRequests ?? [],
      );
      const runtimeErrors: string[] = [];
      context.on("page", (page) => {
        page.on("pageerror", (error) => {
          // WebKit can report a caught service-worker registration failure while
          // a page is navigating away. PWA registration has its own explicit test.
          if (
            browserName === "webkit" &&
            /\/sw\.js due to access control checks\.?$/.test(error.message)
          ) {
            return;
          }
          runtimeErrors.push(error.message);
        });
        page.on("console", (message) => {
          if (
            message.type() === "error" &&
            /hydration|hydrated.*(?:match|mismatch)|server rendered html|server-rendered html|Minified React error #(418|423|425)/i.test(
              message.text(),
            )
          ) {
            runtimeErrors.push("React reported a hydration mismatch");
          }
        });
      });
      context.on("request", (request) => {
        const url = new URL(request.url());
        if (["blob:", "data:"].includes(url.protocol)) return;
        if (url.origin !== origin) violations.push("Unexpected origin");
        if (!["GET", "HEAD"].includes(request.method()))
          violations.push("Unexpected request method");
        if (request.postDataBuffer()?.byteLength)
          violations.push("Unexpected request payload");
        const path = decodeURIComponent(url.pathname);
        const publicPage =
          /^\/(|workspace|tools(?:\/[a-z-]+)?|guides(?:\/[a-z-]+)?|ai-tools\/chat-with-pdf|privacy|offline|about|health|robots\.txt|sitemap\.xml|compare\/[a-z-]+|for\/[a-z-]+)$/.test(
            path,
          );
        const setup = [
          "/sw.js",
          "/offline-assets.json",
          "/favicon.ico",
          "/api/github-stars",
          "/videos/pdfforge-intro.mp4",
          "/videos/pdfforge-intro.webp",
        ].includes(path);
        if (!publicPage && !setup && !assetPaths.has(path))
          violations.push("Unexpected resource path");
        if (
          !frameworkRequests.has(url.pathname + url.search) &&
          ([...url.searchParams.keys()].some((key) => key !== "_rsc") ||
            (url.search && !publicPage))
        )
          violations.push("Unexpected query string");
      });
      await context.routeWebSocket("**/*", (socket) => {
        violations.push("Unexpected WebSocket");
        socket.close();
      });
      await use();
      expect(
        runtimeErrors,
        "Pages must hydrate without uncaught browser errors",
      ).toEqual([]);
      expect(
        violations,
        "Document workflows must only request allowlisted same-origin app assets and public pages without payloads",
      ).toEqual([]);
    },
    { auto: true },
  ],
});
