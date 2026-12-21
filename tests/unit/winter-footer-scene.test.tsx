import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import {
  isWinterSceneDate,
  WinterFooterScene,
} from "@/components/layout/winter-footer-scene";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("uses local December dates across years", () => {
  expect(isWinterSceneDate(new Date(2026, 10, 30, 23, 59))).toBe(false);
  expect(isWinterSceneDate(new Date(2026, 11, 1))).toBe(true);
  expect(isWinterSceneDate(new Date(2026, 11, 27, 23, 59, 59, 999))).toBe(true);
  expect(isWinterSceneDate(new Date(2026, 11, 28))).toBe(false);
  expect(isWinterSceneDate(new Date(2027, 11, 25))).toBe(true);
});

it("renders on the client and hides at midnight", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 27, 23, 59, 59));
  expect(renderToString(<WinterFooterScene />)).toBe("");
  const { container } = render(<WinterFooterScene />);
  expect(container.querySelector('[aria-hidden="true"]')).toBeTruthy();
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(container.querySelector("svg")).toBeNull();
});
