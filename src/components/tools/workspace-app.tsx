"use client";

import { ArrowLeft, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { ToolWorkspace } from "@/components/tools/tool-workspace";
import {
  FavoriteToolButton,
  FavoriteTools,
} from "@/components/tools/favorite-tools";
import { ToolCollections } from "@/components/tools/tool-collections";
import { ToolSearchFeedback } from "@/components/tools/tool-search-feedback";
import { SmartToolFinderPanel } from "@/components/tools/smart-tool-finder";
import { WorkspaceQuickStart } from "@/components/tools/workspace-quick-start";
import {
  selectedToolClassName,
  ToolIconBadge,
} from "@/components/tools/tool-icon-badge";
import { WorkspaceStudio } from "@/components/tools/workspace-studio";
import { EditorialTitle } from "@/components/ui/editorial-title";
import {
  directoryGroups,
  getTool,
  toolCollections,
  tools,
} from "@/config/tools";
import { captureWorkspaceToolSlug } from "@/lib/privacy/tool-location";
import { guardedWorkspaceSlug } from "@/lib/tools/request-editor-switch";
import { searchTools } from "@/lib/tools/search-tools";
import { cn } from "@/lib/utils";

function subscribeWorkspaceHash(onStoreChange: () => void) {
  const notify = () => {
    if (guardedWorkspaceSlug()) return;
    if (!window.location.hash)
      delete document.documentElement.dataset.workspaceTool;
    captureWorkspaceToolSlug();
    onStoreChange();
  };

  window.addEventListener("hashchange", notify);
  window.addEventListener("popstate", notify);
  // Next's same-page links may use pushState without a native hashchange.
  // Keep a local URL fallback for links elsewhere in the site.
  const interval = window.setInterval(notify, 500);

  return () => {
    window.removeEventListener("hashchange", notify);
    window.removeEventListener("popstate", notify);
    window.clearInterval(interval);
  };
}

function getWorkspaceHashSnapshot() {
  // A Back or Forward traversal can change the hash before the user decides
  // whether to discard. Keep the current editor mounted during that decision.
  return guardedWorkspaceSlug() ?? captureWorkspaceToolSlug();
}

function getWorkspaceHashServerSnapshot() {
  return "";
}

export function WorkspaceApp() {
  const slug = useSyncExternalStore(
    subscribeWorkspaceHash,
    getWorkspaceHashSnapshot,
    getWorkspaceHashServerSnapshot,
  );
  const tool = slug ? getTool(slug) : undefined;
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    captureWorkspaceToolSlug();
  }, []);

  const filteredTools = useMemo(() => {
    return searchTools(searchQuery).filter(
      (tool) => activeCategory === "All" || tool.category === activeCategory,
    );
  }, [activeCategory, searchQuery]);

  // If no tool is selected, render the Workspace Launcher Hub
  if (!tool) {
    return (
      <div className="animate-in fade-in mx-auto max-w-6xl space-y-8 duration-200">
        <div className="flex flex-col gap-2">
          <div className="border-border inline-flex w-fit max-w-full flex-wrap items-center gap-2 rounded-2xl border bg-white px-3 py-1 text-xs font-medium text-zinc-800 shadow-2xs">
            <span className="size-2 animate-pulse rounded-full bg-emerald-500" />
            <span>Files stay on your device</span>
          </div>

          <h1 className="text-3xl font-normal tracking-tight text-zinc-950 sm:text-4xl">
            <EditorialTitle>Your PDF workspace</EditorialTitle>
          </h1>
          <p className="max-w-2xl text-base leading-7 text-zinc-700">
            Start with the main tools or explore advanced tasks. All{" "}
            {tools.length} tools process your documents in this browser.
          </p>
        </div>

        <WorkspaceQuickStart />
        <FavoriteTools workspace />
        <SmartToolFinderPanel />

        {/* Filter & Search Bar */}
        <div className="border-border/80 rounded-2xl border bg-white p-4 shadow-2xs">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div
              aria-label="Tool categories"
              role="group"
              className="flex min-w-0 flex-wrap items-center gap-1.5"
            >
              {["All", ...directoryGroups].map((cat) => (
                <button
                  aria-pressed={activeCategory === cat}
                  className={cn(
                    "inline-flex min-h-10 cursor-pointer items-center rounded-full border px-3 text-sm font-medium text-stone-700 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500",
                    activeCategory === cat
                      ? selectedToolClassName
                      : "border-transparent hover:border-stone-200 hover:bg-stone-100 hover:text-zinc-900",
                  )}
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  type="button"
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative min-w-0 lg:w-64 lg:shrink-0">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-3.5 left-3 size-4 text-zinc-400"
              />
              <input
                aria-label="Filter workspace tools"
                className="border-border min-h-11 w-full rounded-full border bg-zinc-50/60 pr-4 pl-9 text-base text-zinc-900 placeholder:text-zinc-500 focus:border-zinc-400 focus:bg-white focus:outline-none"
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Try “join PDFs” or “sign”"
                type="search"
                value={searchQuery}
              />
            </div>
          </div>
          <ToolSearchFeedback
            count={filteredTools.length}
            filtered={activeCategory !== "All" || Boolean(searchQuery.trim())}
            onClear={() => {
              setActiveCategory("All");
              setSearchQuery("");
            }}
          />
        </div>

        {/* Tool Grid */}
        <ToolCollections
          tools={filteredTools}
          gridClassName="lg:grid-cols-3"
          renderTool={(t) => (
            <div className="relative grid" key={t.slug}>
              <a
                aria-label={`Open ${t.title}`}
                className="group flex flex-col rounded-2xl border border-stone-200 bg-white p-5 text-left shadow-2xs transition-colors hover:border-stone-300/70 hover:bg-stone-200/65 focus-visible:border-stone-300/70 focus-visible:bg-stone-200/65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500"
                href={`/workspace#${t.slug}`}
                key={t.slug}
              >
                <div className="flex items-center justify-between">
                  <ToolIconBadge slug={t.slug} />
                  <ChevronRight
                    aria-hidden="true"
                    className="mr-10 size-5 shrink-0 text-stone-500"
                    strokeWidth={1.8}
                  />
                </div>
                <h3 className="mt-4 text-base font-semibold text-zinc-950">
                  {t.title}
                </h3>
                <p className="mt-1 text-sm leading-6 text-stone-600">
                  {t.shortDescription}
                </p>
              </a>
              <div className="absolute top-4 right-3">
                <FavoriteToolButton slug={t.slug} />
              </div>
            </div>
          )}
        />
        {filteredTools.length === 0 ? (
          <p className="text-sm text-zinc-600">No tools match your search.</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="animate-in fade-in space-y-4 duration-200">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <Link
              className="inline-flex items-center gap-1 font-medium text-zinc-600 hover:text-zinc-950"
              href="/workspace"
              onClick={(event) => {
                if (
                  event.button !== 0 ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                event.preventDefault();
                delete document.documentElement.dataset.workspaceTool;
                window.history.pushState(null, "", "/workspace");
                window.dispatchEvent(new Event("hashchange"));
              }}
            >
              <ArrowLeft className="size-3" />
              <span>Workspace Hub</span>
            </Link>
            <span>/</span>
            <span className="font-medium text-zinc-700">{tool.category}</span>
            <span>/</span>
            <span className="font-semibold text-zinc-950">{tool.title}</span>
          </div>

          <h1 className="mt-2 text-2xl font-normal tracking-tight text-zinc-950 sm:text-3xl">
            <EditorialTitle>{tool.title}</EditorialTitle>
          </h1>
          <p className="mt-1 max-w-2xl text-base leading-7 text-zinc-700">
            {tool.description}
          </p>
        </div>
        <FavoriteToolButton slug={tool.slug} />
      </div>
      <WorkspaceStudio
        key={tool.slug}
        tool={tool}
        rail={<ToolRail currentSlug={tool.slug} />}
      >
        <ToolWorkspace tool={tool} />
      </WorkspaceStudio>
    </div>
  );
}

function ToolRail({ currentSlug }: { currentSlug: string }) {
  const [query, setQuery] = useState("");
  const visible = searchTools(query);
  return (
    <nav aria-label="Choose a workspace tool">
      <FavoriteTools workspace />
      <label className="block text-sm font-semibold text-zinc-700">
        Filter tools
        <input
          className="mt-2 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base"
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find a tool…"
          type="search"
          value={query}
        />
      </label>
      <div className="mt-3 max-h-44 space-y-3 overflow-y-auto xl:max-h-[70vh]">
        {toolCollections.map((collection) => {
          const entries = collection.tools.filter((entry) =>
            visible.some((tool) => tool.slug === entry.slug),
          );
          return entries.length ? (
            <div key={collection.id}>
              <h2 className="flex flex-wrap items-center gap-2 px-2 text-xs font-medium text-stone-500">
                {collection.title}
              </h2>
              {entries.map((entry) => (
                <a
                  aria-current={entry.slug === currentSlug ? "page" : undefined}
                  className={cn(
                    "group mt-1 flex min-h-12 items-center gap-2 rounded-xl border px-2 py-2 text-sm font-medium text-zinc-900 transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-stone-500",
                    entry.slug === currentSlug
                      ? selectedToolClassName
                      : "border-transparent hover:bg-stone-100",
                  )}
                  href={`/workspace#${entry.slug}`}
                  key={entry.slug}
                >
                  <ToolIconBadge
                    compact
                    selected={entry.slug === currentSlug}
                    slug={entry.slug}
                  />
                  <span className="min-w-0 flex-1 break-words">
                    {entry.title}
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-stone-500"
                    strokeWidth={1.8}
                  />
                </a>
              ))}
            </div>
          ) : null;
        })}
        {visible.length === 0 ? (
          <p className="text-sm text-zinc-600" role="status">
            No matching tools. Try “join PDFs” or “convert”.
          </p>
        ) : null}
      </div>
      {query.trim() ? (
        <button
          className="mt-2 min-h-11 cursor-pointer rounded-lg px-2 text-sm font-semibold text-zinc-700 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-stone-500"
          onClick={() => setQuery("")}
          type="button"
        >
          Clear tool search
        </button>
      ) : null}
    </nav>
  );
}
