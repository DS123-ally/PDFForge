import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { ChristmasWeekStrip } from "@/components/layout/christmas-week-strip";
import {
  christmasWeekBootstrap,
  christmasWeekMessages,
  getChristmasWeekDay,
} from "@/lib/christmas-week";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: { ready: Promise.resolve() },
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.christmasWeek;
});

it("chooses every daily message only for Christmas Week 2026", () => {
  for (let day = 21; day <= 27; day++) {
    expect(getChristmasWeekDay(new Date(2026, 11, day))).toBe(String(day));
    expect(
      christmasWeekMessages[day as keyof typeof christmasWeekMessages],
    ).toContain("PDFForge");
  }
  expect(getChristmasWeekDay(new Date(2026, 11, 20, 23, 59, 59, 999))).toBe("");
  expect(getChristmasWeekDay(new Date(2026, 11, 27, 23, 59, 59, 999))).toBe(
    "27",
  );
  expect(getChristmasWeekDay(new Date(2026, 11, 28))).toBe("");
  expect(getChristmasWeekDay(new Date(2027, 11, 25))).toBe("");
});

it("uses the same browser date logic before paint and after hydration", () => {
  for (const day of [20, 21, 22, 23, 24, 25, 26, 27, 28]) {
    vi.setSystemTime(new Date(2026, 11, day));
    new Function(christmasWeekBootstrap)();
    expect(document.documentElement.dataset.christmasWeek).toBe(
      getChristmasWeekDay(new Date()),
    );
  }
  expect(renderToString(<ChristmasWeekStrip />)).toContain(
    "data-christmas-week-strip",
  );
});

it("changes at local midnight and has no pause controls", () => {
  vi.setSystemTime(new Date(2026, 11, 26, 23, 59, 59));
  const { container } = render(<ChristmasWeekStrip />);
  expect(document.documentElement.dataset.christmasWeek).toBe("26");
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(document.documentElement.dataset.christmasWeek).toBe("27");
  const panel = container.querySelector('[data-day="27"]')!;
  expect(container.querySelector("button")).toBeNull();
  expect(container.firstChild).not.toHaveAttribute("data-paused");
  expect(panel.querySelectorAll('[aria-hidden="true"]')).toHaveLength(2);
  vi.setSystemTime(new Date(2026, 11, 28));
  act(() => {
    window.dispatchEvent(new Event("focus"));
  });
  expect(document.documentElement.dataset.christmasWeek).toBe("");
});

it("renders without ResizeObserver or the Font Loading API", async () => {
  vi.setSystemTime(new Date(2026, 11, 21, 12));
  vi.unstubAllGlobals();
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: undefined,
  });
  const { container } = render(<ChristmasWeekStrip />);
  await act(async () => {
    window.dispatchEvent(new Event("resize"));
  });
  expect(document.documentElement.dataset.christmasWeek).toBe("21");
  expect(container.querySelector('[data-day="21"] .sr-only')).toHaveTextContent(
    "Christmas Week is on",
  );
});
