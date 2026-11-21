import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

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

it("copies the bare address alongside the support draft in the compact tool footer", async () => {
  const user = userEvent.setup();
  render(<SiteFooter variant="compact" />);

  expect(screen.getByRole("link", { name: "Email support" })).toHaveAttribute(
    "href",
    draft,
  );
  await user.click(screen.getByRole("button", { name: "Copy email address" }));
  expect(await navigator.clipboard.readText()).toBe(address);
  expect(screen.getByRole("status")).toHaveTextContent("Email address copied.");
});

it("selects the address for manual copying when clipboard access is denied and allows a retry", async () => {
  const user = userEvent.setup();
  vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(
    new DOMException("Clipboard access denied", "NotAllowedError"),
  );
  render(<SiteFooter variant="compact" />);
  const copy = screen.getByRole("button", { name: "Copy email address" });
  await user.click(copy);
  const field = screen.getByRole<HTMLInputElement>("textbox", {
    name: "Support email address",
  });
  expect(field).toHaveValue(address);
  expect(field).toHaveFocus();
  expect([field.selectionStart, field.selectionEnd]).toEqual([
    0,
    address.length,
  ]);
  expect(screen.getByRole("status")).toHaveTextContent(
    "Copy the address below manually.",
  );

  await user.click(copy);
  expect(await navigator.clipboard.readText()).toBe(address);
  expect(field).not.toBeInTheDocument();
});
