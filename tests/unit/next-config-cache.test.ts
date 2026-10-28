import { describe, expect, it } from "vitest";

import nextConfig from "../../next.config";

describe("production cache headers", () => {
  it("lets Next manage its chunks and keeps OCR and service-worker cache rules", async () => {
    const headers = (await nextConfig.headers?.()) ?? [];
    const bySource = Object.fromEntries(
      headers.map((entry) => [entry.source, entry.headers]),
    );

    expect(nextConfig.output).toBe("standalone");
    expect(nextConfig.poweredByHeader).toBe(false);

    // Development chunk filenames are stable: making them immutable serves
    // older client components alongside freshly rendered server HTML.
    expect(bySource).not.toHaveProperty("/_next/static/:path*");
    expect(bySource["/ocr/:path*"]).toEqual(
      expect.arrayContaining([
        {
          key: "Cache-Control",
          value: "public, max-age=31536000, immutable",
        },
      ]),
    );
    expect(bySource["/sw.js"]).toEqual(
      expect.arrayContaining([
        {
          key: "Cache-Control",
          value: "no-cache, no-store, must-revalidate",
        },
      ]),
    );
    expect(bySource["/health"]).toEqual(
      expect.arrayContaining([
        { key: "Cache-Control", value: "no-store" },
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
      ]),
    );
  });
});
