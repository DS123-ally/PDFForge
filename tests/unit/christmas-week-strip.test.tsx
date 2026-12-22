import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { ChristmasWeekStrip } from "@/components/layout/christmas-week-strip";
import {
  christmasWeekMessages,
  getChristmasWeekDay,
} from "@/lib/christmas-week";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("selects only the Christmas Week 2026 messages", () => {
  for (let day = 21; day <= 27; day++) {
    expect(getChristmasWeekDay(new Date(2026, 11, day))).toBe(String(day));
  }
  expect(getChristmasWeekDay(new Date(2026, 11, 20))).toBe("");
  expect(getChristmasWeekDay(new Date(2026, 11, 28))).toBe("");
  expect(getChristmasWeekDay(new Date(2027, 11, 25))).toBe("");
});

it("repeats only today's message visually and excludes the whole banner from snippets", () => {
  const html = renderToString(<ChristmasWeekStrip initialDay="21" />);
  expect(html).toContain("data-nosnippet");
  expect(html).toContain('aria-hidden="true"');
  expect(html.split(christmasWeekMessages["21"]).length).toBeGreaterThan(2);
  expect(html).not.toContain(christmasWeekMessages["22"]);
  expect(renderToString(<ChristmasWeekStrip />)).toBe("");
});

it("changes the message at midnight and removes it after the week", () => {
  vi.setSystemTime(new Date(2026, 11, 26, 23, 59, 59));
  const { container } = render(<ChristmasWeekStrip initialDay="26" />);
  expect(container.querySelector("p")?.textContent).toBe(
    christmasWeekMessages["26"],
  );
  act(() => vi.advanceTimersByTime(1000));
  expect(container.querySelector("p")?.textContent).toBe(
    christmasWeekMessages["27"],
  );
  expect(container.textContent).not.toContain(christmasWeekMessages["26"]);
  vi.setSystemTime(new Date(2026, 11, 28));
  act(() => window.dispatchEvent(new Event("focus")));
  expect(container.textContent).toBe("");
});
