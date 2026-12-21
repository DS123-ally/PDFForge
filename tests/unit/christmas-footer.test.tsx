import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import {
  isChristmasFooterDate,
  SeasonalFooter,
} from "@/components/layout/christmas-footer";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

describe("Christmas footer schedule", () => {
  it.each([
    [new Date(2026, 11, 20, 23, 59, 59), false],
    [new Date(2026, 11, 21), true],
    [new Date(2026, 11, 27, 23, 59, 59, 999), true],
    [new Date(2026, 11, 28), false],
    [new Date(2027, 11, 25), false],
  ])("uses visitor-local boundaries for %s", (date, expected) => {
    expect(isChristmasFooterDate(date)).toBe(expected);
  });

  it("renders the normal footer on the server", () => {
    expect(
      renderToString(<SeasonalFooter home>Footer links</SeasonalFooter>),
    ).not.toContain('data-christmas="true"');
  });

  it("switches at midnight without reloading", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 27, 23, 59, 59));
    const { container } = render(
      <SeasonalFooter home>Footer links</SeasonalFooter>,
    );
    expect(container.querySelector("footer")).toHaveAttribute(
      "data-christmas",
      "true",
    );
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(container.querySelector("footer")).not.toHaveAttribute(
      "data-christmas",
    );
  });

  it("allows an explicit preview outside the schedule", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 0, 1));
    window.history.replaceState(null, "", "/?theme=christmas");
    const { container } = render(
      <SeasonalFooter home>Footer links</SeasonalFooter>,
    );
    expect(container.querySelector("footer")).toHaveAttribute(
      "data-christmas",
      "true",
    );
  });
});
