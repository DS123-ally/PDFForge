import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
}));

import Home from "@/app/page";

describe("Home", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("renders the privacy-first homepage message", async () => {
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    render(await Home());

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /Free PDF tools that run on your device\. No uploads\./i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Files stay on your device")).toBeInTheDocument();
  });
});
