import { describe, expect, it } from "vitest";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type {
  StructTreeNode,
  TextContent,
} from "pdfjs-dist/types/src/display/api";
import {
  inspectAccessibility,
  inspectPageAccessibility,
} from "@/lib/pdf/accessibility-check";

const content = (items: TextContent["items"]) =>
  ({ items, styles: {}, lang: null }) as TextContent;
const text = (str: string) => ({
  str,
  dir: "ltr",
  width: 10,
  height: 10,
  transform: [1, 0, 0, 1, 0, 0],
  fontName: "f1",
  hasEOL: false,
});

describe("PDF accessibility inspection", () => {
  it("distinguishes untagged text from blank or image-only pages", () => {
    const untagged = inspectPageAccessibility(
      1,
      null,
      content([text("Hello")]),
    );
    const blank = inspectPageAccessibility(2, null, content([]));
    expect(untagged.findings).toContainEqual(
      expect.objectContaining({ label: "Page structure", status: "issue" }),
    );
    expect(blank.findings).toContainEqual(
      expect.objectContaining({ label: "Selectable text", status: "review" }),
    );
  });

  it("flags missing figure descriptions and exposes tag order for manual review", () => {
    const tree = {
      role: "Root",
      children: [
        { role: "P", children: [{ type: "content", id: "b" }] },
        { role: "Figure", children: [] },
        { role: "P", children: [{ type: "content", id: "a" }] },
      ],
    } as StructTreeNode;
    const marked = content([
      { type: "beginMarkedContentProps", id: "a" },
      text("First in stream"),
      { type: "endMarkedContent", id: "" },
      { type: "beginMarkedContentProps", id: "b" },
      text("Second in stream"),
      { type: "endMarkedContent", id: "" },
    ]);
    const result = inspectPageAccessibility(1, tree, marked);
    expect(result.readingOrder).toEqual([
      "[P]",
      "Second in stream",
      "[Figure]",
      "[P]",
      "First in stream",
    ]);
    expect(result.findings).toContainEqual(
      expect.objectContaining({
        label: "Figure descriptions",
        status: "issue",
      }),
    );
    expect(result.findings).toContainEqual(
      expect.objectContaining({ label: "Reading order", status: "review" }),
    );
    expect(result.findings).not.toContainEqual(
      expect.objectContaining({ label: "Text structure coverage" }),
    );
  });

  it("reports missing metadata and incomplete pages separately and honors cancellation", async () => {
    const pdf = {
      numPages: 1,
      getMetadata: async () => ({ info: {} }),
      getMarkInfo: async () => null,
      getPage: async () => {
        throw Error("unreadable");
      },
    } as unknown as PDFDocumentProxy;
    const controller = new AbortController();
    const result = await inspectAccessibility(pdf, controller.signal, () => {});
    expect(
      result.document.filter((item) => item.status === "issue"),
    ).toHaveLength(3);
    expect(result.pages[0].findings[0].status).toBe("unknown");
    controller.abort();
    await expect(
      inspectAccessibility(pdf, controller.signal, () => {}),
    ).rejects.toThrow();
  });
});
