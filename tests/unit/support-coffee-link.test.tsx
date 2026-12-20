import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  getCoffeeSupportUrl,
  SupportCoffeeLink,
} from "@/components/layout/support-coffee-link";

const envName = "NEXT_PUBLIC_BUY_ME_A_COFFEE_URL";
const exampleUrl = "https://buymeacoffee.com/example-creator";

afterEach(() => vi.unstubAllEnvs());

describe("Buy Me a Coffee support link", () => {
  it("uses the PDFForge creator page by default", () => {
    vi.stubEnv(envName, undefined);
    render(<SupportCoffeeLink />);
    expect(
      screen.getByRole("link", { name: "Buy me a coffee" }),
    ).toHaveAttribute("href", "https://buymeacoffee.com/dsally");
  });

  it("hides the link when explicitly disabled", () => {
    vi.stubEnv(envName, "");
    render(<SupportCoffeeLink />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("opens the configured creator page in a new tab", () => {
    vi.stubEnv(envName, exampleUrl);
    render(<SupportCoffeeLink />);
    const link = screen.getByRole("link", { name: "Buy me a coffee" });
    expect(link).toHaveAttribute("href", exampleUrl);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it.each([
    "https://buymeacoffee.com",
    "http://buymeacoffee.com/example-creator",
    "https://buymeacoffee.com.example.org/example-creator",
    "https://example.org/example-creator",
    "javascript:alert(1)",
  ])("rejects an invalid destination: %s", (url) => {
    expect(getCoffeeSupportUrl(url)).toBeNull();
  });
});
