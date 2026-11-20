import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";

import { SiteFooter } from "@/components/layout/site-footer";

const address = "PdfForge.Support@gmail.com";
const draft = `mailto:${address}?subject=PDFForge%20support`;

it.each(["home", "full"] as const)(
  "shows the support address in the %s footer",
  (variant) => {
    render(<SiteFooter variant={variant} />);

    const support = screen.getByRole("region", { name: "Email support" });
    expect(
      within(support).getByRole("link", { name: address }),
    ).toHaveAttribute("href", draft);
  },
);

it("links directly to the same support draft from the compact tool footer", () => {
  render(<SiteFooter variant="compact" />);

  expect(screen.getByRole("link", { name: "Email support" })).toHaveAttribute(
    "href",
    draft,
  );
});
