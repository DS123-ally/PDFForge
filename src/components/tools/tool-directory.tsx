"use client";

import { useEffect, useMemo, useState } from "react";

import { CategoryFilters } from "@/components/tools/category-filters";
import { SearchInput } from "@/components/tools/search-input";
import { ToolCollections } from "@/components/tools/tool-collections";
import { ToolCard } from "@/components/tools/tool-card";
import {
  FavoriteToolButton,
  FavoriteTools,
} from "@/components/tools/favorite-tools";
import { ToolSearchFeedback } from "@/components/tools/tool-search-feedback";
import { EmptyState } from "@/components/ui/empty-state";
import {
  toolCategories,
  toolCollections,
  type ToolCategory,
} from "@/config/tools";
import {
  getToolsCategoryHref,
  readToolsCategory,
} from "@/lib/privacy/tool-location";
import { searchTools } from "@/lib/tools/search-tools";

type Category = "All" | ToolCategory;

export function ToolDirectory({
  initialCategory = "All",
}: {
  initialCategory?: string;
}) {
  const safeCategory = toolCategories.includes(initialCategory as Category)
    ? (initialCategory as Category)
    : "All";
  const [category, setCategory] = useState<Category>(safeCategory);
  const [query, setQuery] = useState("");

  useEffect(() => {
    function syncHash() {
      const fromHash = readToolsCategory(window.location.hash);
      if (toolCategories.includes(fromHash as Category)) {
        setCategory(fromHash as Category);
      } else if (
        toolCollections.some((collection) => collection.id === fromHash)
      ) {
        setCategory("All");
        setQuery("");
      } else if (!fromHash) {
        setCategory(safeCategory);
        setQuery("");
      }
    }

    syncHash();
    window.addEventListener("hashchange", syncHash);
    window.addEventListener("popstate", syncHash);
    return () => {
      window.removeEventListener("hashchange", syncHash);
      window.removeEventListener("popstate", syncHash);
    };
  }, [safeCategory]);

  useEffect(() => {
    const collection = toolCollections.find(
      (entry) => `#${entry.id}` === window.location.hash,
    );
    if (collection && category === "All" && !query) {
      document.getElementById(collection.id)?.scrollIntoView();
    }
  }, [category, query]);

  const filteredTools = useMemo(() => {
    const matches = searchTools(query);
    return matches.filter(
      (tool) => category === "All" || tool.category === category,
    );
  }, [category, query]);

  return (
    <div>
      <FavoriteTools />
      <nav aria-label="Tool collections" className="mb-6 flex flex-wrap gap-3">
        {toolCollections.map((collection) => (
          <a
            className="inline-flex min-h-11 flex-wrap items-center gap-2 rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold hover:border-red-300 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-red-600"
            href={`#${collection.id}`}
            key={collection.id}
            onClick={(event) => {
              if (
                event.button !== 0 ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey
              )
                return;
              setCategory("All");
              setQuery("");
            }}
          >
            {collection.title}{" "}
            <span className="font-normal text-zinc-500">
              ({collection.tools.length})
            </span>
          </a>
        ))}
      </nav>
      <div className="grid gap-4 xl:grid-cols-[minmax(16rem,1fr)_auto] xl:items-center">
        <SearchInput
          onChange={(event) => setQuery(event.target.value)}
          value={query}
        />
        <CategoryFilters
          active={category}
          onChange={(nextCategory) => {
            setCategory(nextCategory);
            window.history.replaceState(
              null,
              "",
              getToolsCategoryHref(nextCategory),
            );
          }}
        />
      </div>
      <ToolSearchFeedback
        count={filteredTools.length}
        filtered={category !== "All" || Boolean(query.trim())}
        onClear={() => {
          setCategory("All");
          setQuery("");
          window.history.replaceState(null, "", getToolsCategoryHref("All"));
        }}
      />
      {filteredTools.length ? (
        <div className="mt-10">
          <ToolCollections
            tools={filteredTools}
            renderTool={(tool) => (
              <div className="grid">
                <ToolCard tool={tool} />
                <div className="flex justify-end">
                  <FavoriteToolButton slug={tool.slug} />
                </div>
              </div>
            )}
          />
        </div>
      ) : (
        <div className="mt-8">
          <EmptyState
            description="Try another search or choose a different category."
            title="No tools match"
          />
        </div>
      )}
    </div>
  );
}
