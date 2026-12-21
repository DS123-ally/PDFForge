import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

describe("offline manifest service worker validation", () => {
  it("accepts the paper texture but does not allow arbitrary images", () => {
    const script = readFileSync("public/sw.js", "utf8");
    const sandbox = {
      URL,
      self: {
        location: { origin: "https://pdfforge.cv" },
        addEventListener() {},
      },
    };
    const isAllowed = runInNewContext(script + "\nvalidAsset", sandbox) as (
      entry: { url: string; bytes: number; sha256: string },
      group: string,
    ) => boolean;
    const asset = { bytes: 1024, sha256: "a".repeat(64) };
    expect(isAllowed({ ...asset, url: "/paper-grain.png" }, "app")).toBe(true);
    expect(isAllowed({ ...asset, url: "/icons/icon-32.png" }, "app")).toBe(
      true,
    );
    expect(isAllowed({ ...asset, url: "/private.png" }, "app")).toBe(false);
    expect(
      isAllowed({ ...asset, url: "/paper-grain.png?private=1" }, "app"),
    ).toBe(false);
  });
});
