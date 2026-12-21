import { describe, expect, it, vi } from "vitest";
import { groupTranslationRuns } from "@/lib/pdf/translate-pdf";
import { getLocalTranslatorApi } from "@/lib/pdf/local-translator";
import { getTool } from "@/config/tools";
import { getToolSeo } from "@/config/tool-seo";
import { getToolPrivacy } from "@/config/tool-privacy";

describe("PDF translation", () => {
  it("joins nearby runs without combining columns or separate lines", () => {
    const lines = groupTranslationRuns([
      { text: "Hello", x: 10, baseline: 40, width: 30, height: 12 },
      { text: "world", x: 43, baseline: 40, width: 30, height: 12 },
      { text: "Other column", x: 200, baseline: 40, width: 80, height: 12 },
      { text: "Next line", x: 10, baseline: 60, width: 60, height: 12 },
    ]);
    expect(lines.map((line) => line.text)).toEqual([
      "Hello world",
      "Other column",
      "Next line",
    ]);
    expect(lines[0]).toMatchObject({ x: 10, width: 63, baseline: 40 });
  });

  it("groups right-to-left runs without reordering their logical text", () => {
    const lines = groupTranslationRuns([
      { text: "مرحبا", x: 90, baseline: 40, width: 30, height: 12, rtl: true },
      { text: "بكم", x: 57, baseline: 40, width: 30, height: 12, rtl: true },
    ]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ text: "مرحبا بكم", x: 57, width: 63 });
  });

  it("uses only the browser translator, with no fallback when absent", () => {
    vi.stubGlobal("Translator", undefined);
    expect(getLocalTranslatorApi()).toBeUndefined();
    const translator = { create: vi.fn(), availability: vi.fn() };
    vi.stubGlobal("Translator", translator);
    expect(getLocalTranslatorApi()).toBe(translator);
    vi.unstubAllGlobals();
  });

  it("registers the translation workspace in the tool directory", () => {
    expect(getTool("translate-pdf")?.category).toBe("Convert");
    expect(getToolSeo("translate-pdf")?.intro).toContain("on-device");
    expect(getToolPrivacy("translate-pdf")?.writes).toContain(
      "No document text",
    );
  });
});
