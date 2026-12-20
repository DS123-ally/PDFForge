import { act, cleanup, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ExtensionGuard } from "@/components/privacy/extension-guard";

function injectExtensionResource() {
  const img = document.createElement("img");
  img.src = "chrome-extension://example/icon.png";
  img.setAttribute("data-test-extension-resource", "");
  document.body.append(img);
  return img;
}

afterEach(() => {
  cleanup();
  document
    .querySelectorAll("[data-test-extension-resource]")
    .forEach((node) => node.remove());
  vi.useRealTimers();
});

describe("ExtensionGuard", () => {
  it("shows the warning once and dismisses it after ten seconds", async () => {
    vi.useFakeTimers();
    const resource = injectExtensionResource();

    render(
      <StrictMode>
        <ExtensionGuard />
      </StrictMode>,
    );

    expect(screen.getByRole("alert")).toBeVisible();
    act(() => {
      vi.advanceTimersByTime(9_999);
    });
    expect(screen.getByRole("alert")).toBeVisible();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await act(async () => {
      resource.remove();
      injectExtensionResource();
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("detects a resource injected after the page loads", async () => {
    vi.useFakeTimers();
    render(<ExtensionGuard />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await act(async () => {
      injectExtensionResource();
    });
    expect(screen.getByRole("alert")).toBeVisible();
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
