import { expect, it } from "vitest";
import { reviewPrintPages } from "@/lib/pdf/print-readiness";

it("uses the majority sheet even with an unusual cover, and separates landscape layout from paper size", () => {
  const standard = {
    number: 1,
    width: 612,
    height: 792,
    rotation: 0,
    ppi: null,
    incomplete: false,
  };
  const pages = reviewPrintPages([
    { ...standard, width: 420, height: 595 },
    { ...standard, number: 2 },
    { ...standard, number: 3, width: 792, height: 612 },
    { ...standard, number: 4, width: 613, ppi: 300 },
    { ...standard, number: 5, width: 0, height: 0, incomplete: true },
  ]);
  expect(pages[0].findings.join(" ")).toContain("Different paper size");
  expect(pages[1].findings).toEqual([]);
  expect(pages[2].findings).toEqual([
    expect.stringContaining("orientation is landscape"),
  ]);
  expect(pages[3].findings).toEqual([]);
  expect(pages[4].findings).toEqual([expect.stringContaining("incomplete")]);
});
