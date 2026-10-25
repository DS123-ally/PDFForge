import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import Home from "@/app/page";

describe("Home", () => {
  it("renders the privacy-first homepage message", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /clean, redact, and share on your device/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/document processing uses local tools/i),
    ).toBeInTheDocument();
  });
});
