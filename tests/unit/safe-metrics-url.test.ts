import { describe, expect, it } from "vitest";

import {
  safeMetricsUrl,
  safePageView,
  safeWebVital,
} from "@/lib/monitoring/safe-metrics-url";

const origin = "https://pdf.thedinesh.tech";

describe("private monitoring URLs", () => {
  it("drops queries, hashes, and tool identifiers before reporting", () => {
    expect(
      safeMetricsUrl(
        `${origin}/workspace?filename=private.pdf#merge-pdf`,
        origin,
      ),
    ).toBe(`${origin}/workspace`);
    expect(safeMetricsUrl(`${origin}/tools/merge-pdf`, origin)).toBe(
      `${origin}/tools/[tool]`,
    );
  });

  it("rejects external and unknown paths", () => {
    expect(safeMetricsUrl("https://other.test/private", origin)).toBeNull();
    expect(safeMetricsUrl(`${origin}/files/private.pdf`, origin)).toBeNull();
    expect(safeMetricsUrl("not a url", origin)).toBeNull();
  });

  it("sends page views and web vitals without private paths or custom events", () => {
    expect(
      safePageView(
        { type: "pageview", url: `${origin}/workspace?file=secret.pdf` },
        origin,
      ),
    ).toEqual({ type: "pageview", url: `${origin}/workspace` });
    expect(
      safePageView({ type: "event", url: `${origin}/workspace` }, origin),
    ).toBeNull();
    expect(
      safeWebVital(
        { type: "vital", url: `${origin}/tools/merge-pdf`, route: "/private" },
        origin,
      ),
    ).toEqual({
      type: "vital",
      url: `${origin}/tools/[tool]`,
      route: "/tools/[tool]",
    });
  });
});
