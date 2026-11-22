"use client";

import { ChevronRight, Search } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import {
  selectedToolClassName,
  ToolIconBadge,
} from "@/components/tools/tool-icon-badge";
import {
  captureWorkspaceToolSlug,
  getWorkspaceHref,
} from "@/lib/privacy/tool-location";
import { requestEditorSwitch } from "@/lib/tools/request-editor-switch";
import { readRecentTools } from "@/lib/tools/recent-tools";
import { searchTools } from "@/lib/tools/search-tools";
import type { ToolDefinition } from "@/config/tools";
import { cn } from "@/lib/utils";

type CommandPaletteProps = {
  onSelect?: (slug: string) => void;
  className?: string;
};

function subscribeHydration() {
  return () => {};
}

/** A registry-backed tool picker. Only a tool slug enters the location hash. */
export function CommandPalette({ onSelect, className }: CommandPaletteProps) {
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false,
  );
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [recentTools, setRecentTools] = useState<ToolDefinition[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const id = useId();
  const searching = Boolean(query.trim());
  const recent = searching ? [] : recentTools;
  const groups = [
    { label: "Recently used", tools: recent, startIndex: 0 },
    {
      label: searching
        ? "Search results"
        : recent.length
          ? "Other tools"
          : "All tools",
      tools: searchTools(query).filter((tool) => !recent.includes(tool)),
      startIndex: recent.length,
    },
  ];
  const matches = groups.flatMap((group) => group.tools);
  const shortcut =
    hydrated && /Mac|iPhone|iPad/i.test(navigator.platform) ? "⌘ K" : "Ctrl K";
  const selectedIndex = Math.min(activeIndex, Math.max(0, matches.length - 1));

  const close = useCallback(() => {
    setOpen(false);
  }, []);

  const show = useCallback((trigger?: HTMLElement) => {
    returnFocusRef.current =
      trigger ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null);
    setQuery("");
    setRecentTools(readRecentTools());
    setActiveIndex(0);
    setOpen(true);
  }, []);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        if (!dialogRef.current?.open && document.querySelector("dialog[open]"))
          return;
        event.preventDefault();
        if (dialogRef.current?.open) close();
        else show();
      }
    }

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [close, show]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      inputRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
      const previous = returnFocusRef.current;
      if (previous?.isConnected) previous.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (selectedIndex === 0) {
      document.getElementById(`${id}-results`)?.scrollTo({ top: 0 });
      return;
    }
    document
      .getElementById(`${id}-option-${selectedIndex}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [id, open, selectedIndex, query]);

  function selectTool(slug: string) {
    close();
    if (onSelect) {
      onSelect(slug);
    } else {
      const workspace = window.location.pathname === "/workspace";
      if (workspace && captureWorkspaceToolSlug() === slug) return;
      requestEditorSwitch(() => {
        if (workspace) window.location.hash = slug;
        else window.location.assign(getWorkspaceHref(slug));
      });
    }
  }

  return (
    <>
      <button
        aria-haspopup="dialog"
        aria-label="Find a tool"
        disabled={!hydrated}
        className={cn(
          "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-700 shadow-2xs hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600",
          className,
        )}
        onClick={(event) => show(event.currentTarget)}
        type="button"
      >
        <Search aria-hidden="true" className="size-4" />
        <span className="hidden sm:inline">Find a tool</span>
        <kbd className="hidden rounded border border-zinc-200 px-1.5 py-0.5 text-[10px] text-zinc-500 sm:inline">
          {shortcut}
        </kbd>
      </button>
      <dialog
        aria-describedby={`${id}-description`}
        aria-labelledby={`${id}-title`}
        className="m-auto w-[calc(100%_-_2rem)] max-w-2xl overflow-hidden rounded-2xl border border-stone-200 bg-[#fcfbf9] p-0 text-zinc-950 shadow-2xl backdrop:bg-black/35"
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          // Explicit cycling also supports Safari configurations that skip
          // buttons in their native keyboard tab order.
          const targets = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>(
              'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
            ),
          ).filter((element) => element.getClientRects().length > 0);
          if (!targets.length) return;
          event.preventDefault();
          const current = targets.indexOf(
            document.activeElement as HTMLElement,
          );
          const direction = event.shiftKey ? -1 : 1;
          targets[
            (current + direction + targets.length) % targets.length
          ].focus();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            const bounds = event.currentTarget.getBoundingClientRect();
            if (
              event.clientX < bounds.left ||
              event.clientX > bounds.right ||
              event.clientY < bounds.top ||
              event.clientY > bounds.bottom
            ) {
              close();
            }
          }
        }}
        ref={dialogRef}
      >
        <h2 className="sr-only" id={`${id}-title`}>
          Find a tool
        </h2>
        <p className="sr-only" id={`${id}-description`}>
          Search tools, categories, or tasks such as join PDFs or reduce size.
          Use arrow keys and Enter to open a tool.
        </p>
        <div className="flex items-center gap-3 border-b border-stone-200 px-4 py-3 focus-within:border-stone-400 sm:px-5">
          <Search
            aria-hidden="true"
            className="pointer-events-none size-5 shrink-0 text-stone-600"
          />
          <input
            aria-activedescendant={
              matches.length ? `${id}-option-${selectedIndex}` : undefined
            }
            aria-autocomplete="list"
            aria-controls={`${id}-results`}
            aria-expanded={open}
            aria-label="Search workspace tools"
            autoComplete="off"
            className="h-10 min-w-0 flex-1 border-0 bg-transparent text-base text-zinc-900 outline-none placeholder:text-stone-500 sm:text-lg"
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                if (!matches.length) return;
                const direction = event.key === "ArrowDown" ? 1 : -1;
                setActiveIndex(
                  (selectedIndex + direction + matches.length) % matches.length,
                );
              } else if (event.key === "Home") {
                event.preventDefault();
                setActiveIndex(0);
              } else if (event.key === "End") {
                event.preventDefault();
                setActiveIndex(Math.max(0, matches.length - 1));
              } else if (event.key === "Enter" && matches[selectedIndex]) {
                event.preventDefault();
                selectTool(matches[selectedIndex].slug);
              }
            }}
            ref={inputRef}
            placeholder="Search or describe a task"
            role="combobox"
            spellCheck={false}
            type="text"
            value={query}
          />
          <button
            aria-label="Close tool search"
            className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500"
            onClick={close}
            type="button"
          >
            <kbd className="rounded-md border border-stone-200 bg-stone-100 px-2 py-1 text-[11px] font-medium text-stone-600">
              ESC
            </kbd>
          </button>
        </div>
        <div
          aria-label="Workspace tools"
          className="max-h-[min(55dvh,28rem)] overflow-y-auto overscroll-contain px-2 pb-3"
          id={`${id}-results`}
          role="listbox"
        >
          {groups
            .filter((group) => group.tools.length > 0)
            .map((group) => (
              <div aria-label={group.label} key={group.label} role="group">
                <p
                  aria-hidden="true"
                  className="px-3 pt-4 pb-2 text-xs font-medium text-stone-500"
                >
                  {group.label}
                </p>
                {group.tools.map((tool, groupIndex) => {
                  const index = group.startIndex + groupIndex;
                  return (
                    <div
                      aria-selected={index === selectedIndex}
                      className={cn(
                        "group flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 text-zinc-900 transition-colors",
                        index === selectedIndex
                          ? selectedToolClassName
                          : "border-transparent hover:bg-stone-100",
                      )}
                      id={`${id}-option-${index}`}
                      key={tool.slug}
                      onClick={() => selectTool(tool.slug)}
                      onMouseEnter={() => setActiveIndex(index)}
                      role="option"
                    >
                      <ToolIconBadge
                        selected={index === selectedIndex}
                        slug={tool.slug}
                      />
                      <div className="min-w-0 flex-1">
                        <span className="text-sm font-semibold sm:text-base">
                          {tool.title}
                        </span>
                        <p className="mt-0.5 text-xs leading-5 text-stone-600 sm:text-sm">
                          {tool.shortDescription}
                        </p>
                      </div>
                      <ChevronRight
                        aria-hidden="true"
                        className="size-5 shrink-0 text-stone-500"
                        strokeWidth={1.8}
                      />
                    </div>
                  );
                })}
              </div>
            ))}
        </div>
        {!matches.length ? (
          <p className="px-5 pb-6 text-sm text-zinc-600" role="status">
            No tools found. Try “redact”, “convert”, or a category.
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-stone-200 px-5 py-3 text-[11px] text-stone-500">
          <span className="inline-flex items-center gap-1.5">
            <kbd className="rounded border border-stone-200 bg-stone-100 px-1.5 py-0.5">
              ↑↓
            </kbd>
            Navigate
          </span>
          <span className="inline-flex items-center gap-1.5">
            <kbd className="rounded border border-stone-200 bg-stone-100 px-1.5 py-0.5">
              ↵
            </kbd>
            Open
          </span>
          <span className="inline-flex items-center gap-1.5">
            <kbd className="rounded border border-stone-200 bg-stone-100 px-1.5 py-0.5">
              ESC
            </kbd>
            Close
          </span>
          <span aria-live="polite" className="ml-auto">
            {matches.length} {matches.length === 1 ? "tool" : "tools"}
          </span>
        </div>
      </dialog>
    </>
  );
}
