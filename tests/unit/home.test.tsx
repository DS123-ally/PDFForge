import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

import Home from "@/app/page";

describe("Home", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("renders the privacy-first homepage message", () => {
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    render(<Home />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /Merge, organize, and protect on your device/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Files stay on your device")).toBeInTheDocument();
  });
});
