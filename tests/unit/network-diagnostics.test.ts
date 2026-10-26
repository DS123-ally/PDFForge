import { describe, expect, it } from "vitest";
import {
  classifyObservedUrl,
  startNetworkDiagnostics,
} from "@/lib/privacy/network-diagnostics";

describe("privacy diagnostics", () => {
  it("does not crash the application when service-worker access is denied", () => {
    const descriptor = Object.getOwnPropertyDescriptor(
      navigator,
      "serviceWorker",
    );
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      get() {
        throw new DOMException("Unavailable", "SecurityError");
      },
    });
    try {
      const stop = startNetworkDiagnostics();
      expect(stop).toBeTypeOf("function");
      stop();
    } finally {
      if (descriptor)
        Object.defineProperty(navigator, "serviceWorker", descriptor);
      else Reflect.deleteProperty(navigator, "serviceWorker");
    }
  });
  it("retains categories without sensitive paths, queries or fragments", () => {
    const origin = "https://example.test";
    for (const path of [
      "/client-secret.pdf",
      "/workspace?password=secret",
      "/_next/static/app.js?name=client-secret.pdf",
      "https://other.test/client-secret",
    ]) {
      const result = classifyObservedUrl(path, origin);
      expect(result?.expected).toBe(false);
      expect(JSON.stringify(result)).not.toContain("secret");
    }
    expect(
      classifyObservedUrl("/ocr/eng.traineddata.gz", origin),
    ).toMatchObject({ expected: true, label: "English OCR asset" });
    expect(
      classifyObservedUrl("blob:https://example.test/secret", origin),
    ).toBeNull();
  });
});
