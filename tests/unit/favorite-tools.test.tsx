import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import {
  FavoriteToolButton,
  FavoriteTools,
} from "@/components/tools/favorite-tools";
import {
  favoriteToolsKey,
  toggleFavoriteTool,
} from "@/lib/tools/favorite-tools";

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

it("saves only tool names on explicit pinning and updates other mounted views", () => {
  render(
    <>
      <FavoriteToolButton slug="merge-pdf" />
      <FavoriteTools workspace />
    </>,
  );
  expect(localStorage.getItem(favoriteToolsKey)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Pin Merge PDF" }));
  expect(JSON.parse(localStorage.getItem(favoriteToolsKey)!)).toEqual([
    "Merge PDF",
  ]);
  const favorites = screen.getByRole("region", { name: "Favorite tools" });
  expect(
    within(favorites).getByRole("link", { name: "Merge PDF" }),
  ).toHaveAttribute("href", "/workspace#merge-pdf");
  fireEvent.click(
    within(favorites).getByRole("button", { name: "Unpin Merge PDF" }),
  );
  expect(screen.queryByRole("region", { name: "Favorite tools" })).toBeNull();
  expect(localStorage.getItem(favoriteToolsKey)).toBeNull();
});

it("ignores malformed and unknown entries and follows cross-tab storage changes", () => {
  localStorage.setItem(favoriteToolsKey, "invalid");
  render(<FavoriteTools />);
  expect(screen.queryByRole("region")).toBeNull();
  act(() => {
    localStorage.setItem(
      favoriteToolsKey,
      JSON.stringify([
        "Merge PDF",
        "Merge PDF",
        "private.pdf",
        { name: "Split PDF" },
      ]),
    );
    window.dispatchEvent(
      new StorageEvent("storage", { key: favoriteToolsKey }),
    );
  });
  expect(screen.getAllByRole("link")).toHaveLength(1);
  act(() => {
    localStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
  });
  expect(screen.queryByRole("region")).toBeNull();
  expect(toggleFavoriteTool("unknown-tool")).toBe(false);
});

it("reports unavailable storage without breaking the tool", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("Storage disabled");
  });
  render(<FavoriteToolButton slug="merge-pdf" />);
  fireEvent.click(screen.getByRole("button", { name: "Pin Merge PDF" }));
  expect(screen.getByRole("status")).toHaveTextContent("could not be saved");
  expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "false");
});
