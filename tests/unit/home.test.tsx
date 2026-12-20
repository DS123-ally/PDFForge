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
    const videoSection = screen.getByRole("region", {
      name: "See PDFForge in action",
    });
    const guidesSection = screen.getByRole("region", {
      name: "Prepare sensitive PDFs before sharing",
    });
    expect(videoSection.nextElementSibling).toBe(guidesSection);
    const video = videoSection.querySelector("video");
    expect(video).toHaveAttribute("controls");
    expect(video).toHaveAttribute("preload", "none");
    expect(video).not.toHaveAttribute("autoplay");
    expect(video?.querySelector("source")).toHaveAttribute(
      "src",
      "/videos/pdfforge-intro.mp4",
    );
  });
});
