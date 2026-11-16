import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

import Home from "@/app/page";

describe("Home", () => {
  it("renders the privacy-first homepage message", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /merge, organize, and protect on your device/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/protect your PDFs without uploading your documents/i),
    ).toBeInTheDocument();
  });
});
