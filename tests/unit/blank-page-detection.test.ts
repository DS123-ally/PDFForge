import { describe, expect, it } from "vitest";

import { isLikelyBlankImage } from "@/lib/pdf/blank-page-detection";

function sheet(width = 100, height = 100) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  pixels.fill(255);
  return { pixels, width, height };
}

function mark(
  pixels: Uint8ClampedArray,
  width: number,
  x: number,
  y: number,
  red = 0,
  green = 0,
  blue = 0,
) {
  const offset = (y * width + x) * 4;
  pixels.set([red, green, blue, 255], offset);
}

describe("likely blank page image", () => {
  it("accepts a white page with small scan dust and an edge shadow", () => {
    const { pixels, width, height } = sheet();
    for (let y = 0; y < height; y += 1) mark(pixels, width, 0, y);
    mark(pixels, width, 50, 50);
    mark(pixels, width, 51, 50);
    expect(isLikelyBlankImage(pixels, width, height)).toBe(true);
  });

  it("keeps pages with dark or colored content", () => {
    const dark = sheet();
    const colored = sheet();
    for (let x = 20; x < 80; x += 1) {
      mark(dark.pixels, dark.width, x, 50);
      mark(colored.pixels, colored.width, x, 50, 180, 220, 245);
    }
    expect(isLikelyBlankImage(dark.pixels, dark.width, dark.height)).toBe(
      false,
    );
    expect(
      isLikelyBlankImage(colored.pixels, colored.width, colored.height),
    ).toBe(false);
  });

  it("rejects missing pixel data", () => {
    expect(isLikelyBlankImage(new Uint8ClampedArray(0), 100, 100)).toBe(false);
  });
});
