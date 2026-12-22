"use client";

import { Star } from "lucide-react";
import { useState } from "react";
import { getTool } from "@/config/tools";
import { getToolHref, getWorkspaceHref } from "@/lib/privacy/tool-location";
import {
  toggleFavoriteTool,
  useFavoriteTools,
} from "@/lib/tools/favorite-tools";

export function FavoriteToolButton({ slug }: { slug: string }) {
  const favorites = useFavoriteTools();
  const [error, setError] = useState(false);
  const tool = getTool(slug);
  if (!tool) return null;
  const pinned = favorites.some((entry) => entry.slug === slug);
  return (
    <div>
      <button
        type="button"
        aria-pressed={pinned}
        aria-label={`${pinned ? "Unpin" : "Pin"} ${tool.title}`}
        title={pinned ? "Remove from favorites" : "Add to favorites"}
        className="inline-grid size-11 shrink-0 place-items-center rounded-lg text-zinc-700 hover:bg-zinc-100 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-red-600"
        onClick={() => setError(!toggleFavoriteTool(slug))}
      >
        <Star
          aria-hidden="true"
          className={pinned ? "size-5 text-red-600" : "size-5"}
          fill={pinned ? "currentColor" : "none"}
        />
      </button>
      {error && (
        <p role="status" className="text-xs text-red-700">
          Favorites could not be saved on this device.
        </p>
      )}
    </div>
  );
}

export function FavoriteTools({ workspace = false }: { workspace?: boolean }) {
  const favorites = useFavoriteTools();
  if (!favorites.length) return null;
  return (
    <section
      aria-label="Favorite tools"
      className="mb-6 rounded-2xl border border-zinc-200 bg-white p-4"
    >
      <h2 className="text-base font-semibold text-zinc-950">Favorite tools</h2>
      <p className="mt-1 text-sm text-zinc-600">
        Pinned on this device. Only tool names are saved.
      </p>
      <ul className="mt-3 flex flex-wrap gap-3">
        {favorites.map((tool) => (
          <li
            key={tool.slug}
            className="flex flex-wrap items-center gap-1 rounded-xl border border-zinc-200 px-2"
          >
            <a
              className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-zinc-900 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-red-600"
              href={
                workspace ? getWorkspaceHref(tool.slug) : getToolHref(tool.slug)
              }
            >
              {tool.title}
            </a>
            <FavoriteToolButton slug={tool.slug} />
          </li>
        ))}
      </ul>
    </section>
  );
}
