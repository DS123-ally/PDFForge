import { afterEach, expect, it, vi } from "vitest";

import { readRecentTools, rememberTool } from "@/lib/tools/recent-tools";

const storageKey = "forge.recent-tools.v1";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem(storageKey);
});

it("discards unknown names and duplicates and reads at most three tools", () => {
  localStorage.setItem(
    storageKey,
    JSON.stringify([
      "old tool",
      "Merge PDF",
      "Merge PDF",
      { file: "private.pdf" },
      "Split PDF",
      "Compress PDF",
      "Rotate PDF",
    ]),
  );
  expect(readRecentTools().map((tool) => tool.title)).toEqual([
    "Merge PDF",
    "Split PDF",
    "Compress PDF",
  ]);
});

it("handles malformed or unavailable storage without interrupting tool use", () => {
  localStorage.setItem(storageKey, "invalid");
  expect(readRecentTools()).toEqual([]);
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("Storage disabled");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("Storage disabled");
  });
  expect(readRecentTools()).toEqual([]);
  expect(() => rememberTool("compress-pdf")).not.toThrow();
});
