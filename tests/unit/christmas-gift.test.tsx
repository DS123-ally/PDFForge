import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChristmasGift } from "@/components/home/christmas-gift";

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/");
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Christmas gift", () => {
  it.each([
    [new Date(2026, 11, 22, 23, 59, 59), false],
    [new Date(2026, 11, 23), true],
    [new Date(2026, 11, 26, 23, 59, 59), true],
    [new Date(2026, 11, 27), false],
  ])("uses the separate gift dates at %s", (date, visible) => {
    vi.setSystemTime(date);
    render(<ChristmasGift />);
    expect(Boolean(screen.queryByRole("button", { name: /Santa has/ }))).toBe(
      visible,
    );
  });
  it("closes the experience at midnight on December 27", () => {
    vi.setSystemTime(new Date(2026, 11, 26, 23, 59, 59));
    render(<ChristmasGift />);
    fireEvent.click(screen.getByRole("button", { name: /Santa has/ }));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(
      screen.queryByRole("button", { name: /Santa has/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("personalises a wish and clears it when the dialog closes", () => {
    vi.setSystemTime(new Date(2026, 11, 23));
    render(<ChristmasGift />);
    fireEvent.click(screen.getByRole("button", { name: /Santa has/ }));
    fireEvent.change(screen.getByLabelText("Your name"), {
      target: { value: "  Dinesh  " },
    });
    fireEvent.submit(screen.getByLabelText("Your name").closest("form")!);
    expect(screen.getByText("Ho ho ho, Dinesh!")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Download greeting" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    fireEvent.click(screen.getByRole("button", { name: /Santa has/ }));
    expect(screen.getByLabelText("Your name")).toHaveValue("");
    expect(screen.queryByText("Ho ho ho, Dinesh!")).not.toBeInTheDocument();
  });
});
