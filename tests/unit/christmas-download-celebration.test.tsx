import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { renderToString } from "react-dom/server";
import {
  ChristmasDownloadCelebration,
  isChristmasDownloadDate,
} from "@/components/tools/christmas-download-celebration";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("uses local December 21–27 dates every year", () => {
  for (const year of [2026, 2027]) {
    expect(isChristmasDownloadDate(new Date(year, 10, 30, 23, 59))).toBe(false);
    expect(isChristmasDownloadDate(new Date(year, 11, 1))).toBe(false);
    expect(
      isChristmasDownloadDate(new Date(year, 11, 20, 23, 59, 59, 999)),
    ).toBe(false);
    expect(isChristmasDownloadDate(new Date(year, 11, 21))).toBe(true);
    expect(
      isChristmasDownloadDate(new Date(year, 11, 27, 23, 59, 59, 999)),
    ).toBe(true);
    expect(isChristmasDownloadDate(new Date(year, 11, 28))).toBe(false);
  }
});

it("starts the celebration at local midnight on December 21", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 20, 23, 59, 59));
  render(
    <ChristmasDownloadCelebration>
      <button>Download</button>
    </ChristmasDownloadCelebration>,
  );
  expect(screen.queryByRole("status")).toBeNull();
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(screen.getByRole("status")).toHaveTextContent("Wrapped and ready!");
});

it("celebrates successful outputs once while leaving downloads usable", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 27, 12));
  const download = vi.fn();
  const result = {};
  const view = (output: unknown, local = true) => (
    <ChristmasDownloadCelebration result={output} browserOnly={local}>
      <button onClick={download}>Download</button>
    </ChristmasDownloadCelebration>
  );
  const { container, rerender } = render(view(null));
  expect(screen.queryByRole("status")).toBeNull();
  expect(container.querySelector("svg")).toBeNull();
  rerender(view(result));
  expect(container.querySelectorAll("svg path")).toHaveLength(20);
  expect(screen.getByRole("status")).toHaveTextContent(
    "Your file never left your device.",
  );
  const burst = container.querySelector("svg");
  rerender(view(result));
  expect(container.querySelector("svg")).toBe(burst);
  fireEvent.click(screen.getByRole("button"));
  expect(download).toHaveBeenCalledOnce();
  rerender(view({}));
  expect(container.querySelector("svg")).not.toBe(burst);
  rerender(view(null)); // failure or processing has no celebration
  expect(screen.queryByRole("status")).toBeNull();
  rerender(view({}, false));
  expect(screen.getByRole("status")).not.toHaveTextContent(
    "Your file never left your device.",
  );
});

it("hydrates safely and restores the normal state on December 28", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 27, 23, 59, 59));
  const ui = (
    <ChristmasDownloadCelebration>
      <button>Download</button>
    </ChristmasDownloadCelebration>
  );
  expect(renderToString(ui)).not.toContain("Wrapped and ready!");
  render(ui);
  expect(screen.getByRole("status")).toHaveTextContent("Wrapped and ready!");
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.getByRole("button")).toBeEnabled();
});

it("waits for the download button to enter the viewport and plays only once", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 21, 12));
  let notify: IntersectionObserverCallback;
  const disconnect = vi.fn();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: IntersectionObserverCallback) {
        notify = callback;
      }
      observe = vi.fn();
      disconnect = disconnect;
    },
  );
  const result = {};
  const ui = (
    <ChristmasDownloadCelebration result={result}>
      <button>Download</button>
    </ChristmasDownloadCelebration>
  );
  const { container, rerender } = render(ui);
  expect(screen.getByRole("status")).toBeTruthy();
  expect(container.querySelector("svg")).toBeNull();
  act(() => {
    notify!(
      [{ isIntersecting: false } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
  });
  expect(container.querySelector("svg")).toBeNull();
  act(() => {
    notify!(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
  });
  const stars = container.querySelector("svg");
  expect(stars).toBeTruthy();
  expect(disconnect).toHaveBeenCalled();
  rerender(ui);
  act(() => {
    notify!(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
  });
  expect(container.querySelector("svg")).toBe(stars);
});
