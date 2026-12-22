"use client";

import { useMemo, useSyncExternalStore } from "react";
import { getTool, tools, type ToolDefinition } from "@/config/tools";

export const favoriteToolsKey = "forge.favorite-tools.v1";
const changedEvent = "forge:favorite-tools-changed";

function snapshot() {
  try {
    return localStorage.getItem(favoriteToolsKey) ?? "[]";
  } catch {
    return "[]";
  }
}

function parseFavorites(raw: string): ToolDefinition[] {
  try {
    const names: unknown = JSON.parse(raw);
    if (!Array.isArray(names)) return [];
    return tools.filter((tool) => names.includes(tool.title));
  } catch {
    return [];
  }
}

function subscribe(notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === favoriteToolsKey || event.key === null) notify();
  };
  window.addEventListener(changedEvent, notify);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(changedEvent, notify);
    window.removeEventListener("storage", onStorage);
  };
}

export function toggleFavoriteTool(slug: string): boolean {
  const tool = getTool(slug);
  if (!tool) return false;
  const names = parseFavorites(snapshot()).map((entry) => entry.title);
  const next = names.includes(tool.title)
    ? names.filter((name) => name !== tool.title)
    : [...names, tool.title];
  try {
    // Only public registry names are persisted, after an explicit user action.
    if (next.length)
      localStorage.setItem(favoriteToolsKey, JSON.stringify(next));
    else localStorage.removeItem(favoriteToolsKey);
    window.dispatchEvent(new Event(changedEvent));
    return true;
  } catch {
    return false;
  }
}

export function useFavoriteTools() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => "[]");
  return useMemo(() => parseFavorites(raw), [raw]);
}
