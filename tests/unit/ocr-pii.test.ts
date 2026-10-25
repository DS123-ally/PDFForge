import { describe, expect, it } from "vitest";

import { findPiiMatches } from "@/lib/pdf/find-pii";
import { ocrWordsToTextRuns } from "@/lib/pdf/ocr-pii";

describe("ocrWordsToTextRuns", () => {
  it("keeps OCR word positions and spaces for PII matching", () => {
    const runs = ocrWordsToTextRuns(
      [
        { text: "Contact", x0: 10, x1: 80, y0: 20, y1: 40 },
        { text: "jane@example.com", x0: 90, x1: 250, y0: 20, y1: 40 },
        { text: "Other", x0: 10, x1: 60, y0: 80, y1: 100 },
      ],
      2,
      400,
    );
    const matches = findPiiMatches(
      runs,
      { presets: ["email"] },
      { height: 400, width: 300 },
    );

    expect(runs.map((run) => run.str).join("")).toBe(
      "Contact jane@example.comOther",
    );
    expect(matches).toHaveLength(1);
    expect(matches[0].text).toBe("jane@example.com");
    expect(matches[0].box.pageNumber).toBe(2);
    expect(matches[0].box.left).toBeGreaterThan(20);
  });
});
