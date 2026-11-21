import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { advancedTools, tools } from "@/config/tools";
import { ToolDirectory } from "@/components/tools/tool-directory";

describe("ToolDirectory", () => {
  beforeEach(() => window.history.replaceState(null, "", "/tools"));
  afterEach(cleanup);

  it("keeps all registered tools available in separate main and advanced collections", () => {
    render(<ToolDirectory />);
    const main = screen.getByRole("region", { name: "Main tools" });
    const advanced = screen.getByRole("region", { name: "Advanced tools" });
    const mainLinks = within(main).getAllByRole("link");
    const advancedLinks = within(advanced).getAllByRole("link");
    const links = [...mainLinks, ...advancedLinks];
    expect(
      advancedLinks.find(
        (link) => link.getAttribute("href") === "/tools/bookmark-editor",
      ),
    ).toHaveAccessibleName(/Bookmark Editor/);

    expect(mainLinks).toHaveLength(10);
    expect(advancedLinks).toHaveLength(advancedTools.length);
    expect(new Set(links.map((link) => link.getAttribute("href"))).size).toBe(
      tools.length,
    );
    expect(mainLinks[0]).toHaveAttribute("href", "/tools/merge-pdf");
    expect(
      advancedLinks.find(
        (link) => link.getAttribute("href") === "/tools/private-recipes",
      ),
    ).toHaveAccessibleName(/PDF Workflows/);
  });

  it("filters both collections and restores every tool when filters are cleared", async () => {
    const user = userEvent.setup();
    render(<ToolDirectory />);
    await user.click(screen.getByRole("button", { name: "Convert" }));
    expect(
      screen.getByRole("link", { name: /Images to PDF/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Word to PDF/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Merge PDF/ }),
    ).not.toBeInTheDocument();

    const search = screen.getByRole("searchbox", { name: "Search PDF tools" });
    await user.type(search, "Word to PDF");
    expect(
      screen.queryByRole("region", { name: "Main tools" }),
    ).not.toBeInTheDocument();
    expect(
      within(
        screen.getByRole("region", { name: "Advanced tools" }),
      ).getAllByRole("link"),
    ).toHaveLength(1);

    await user.clear(search);
    await user.click(screen.getByRole("button", { name: "All" }));
    expect(
      within(screen.getByRole("region", { name: "Main tools" })).getAllByRole(
        "link",
      ),
    ).toHaveLength(10);
    expect(
      within(
        screen.getByRole("region", { name: "Advanced tools" }),
      ).getAllByRole("link"),
    ).toHaveLength(advancedTools.length);
  });

  it("filters tools by search text", async () => {
    const user = userEvent.setup();
    render(<ToolDirectory />);

    await user.type(
      screen.getByRole("searchbox", { name: "Search PDF tools" }),
      "metadata",
    );

    expect(
      screen.getByRole("heading", { name: "Remove Metadata" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Merge PDF" }),
    ).not.toBeInTheDocument();
  });

  it("finds PDF Workflows by its previous recipe terminology and keeps its link", async () => {
    const user = userEvent.setup();
    render(<ToolDirectory />);

    await user.type(
      screen.getByRole("searchbox", { name: "Search PDF tools" }),
      "recipe",
    );

    expect(screen.getByRole("link", { name: /PDF Workflows/ })).toHaveAttribute(
      "href",
      "/tools/private-recipes",
    );
  });

  it("finds everyday tasks and clears both the category and query in one action", async () => {
    const user = userEvent.setup();
    render(<ToolDirectory />);
    const search = screen.getByRole("searchbox", { name: "Search PDF tools" });
    await user.type(search, "join PDFs");
    expect(screen.getByRole("link", { name: /Merge PDF/ })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      `1 of ${tools.length} tools match`,
    );

    await user.click(screen.getByRole("button", { name: "Security" }));
    expect(
      screen.getByRole("heading", { name: "No tools match" }),
    ).toBeInTheDocument();
    expect(window.location.hash).toBe("#Security");
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(search).toHaveValue("");
    expect(window.location.hash).toBe("");
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      `${tools.length} tools available`,
    );
    expect(
      screen.queryByRole("button", { name: "Clear filters" }),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Main tools" })).getAllByRole(
        "link",
      ),
    ).toHaveLength(10);
  });
});
