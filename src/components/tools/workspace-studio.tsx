"use client";

import {
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { ShieldCheck } from "lucide-react";

import { WorkspacePanelContext } from "@/components/tools/workspace-panels";
import { getToolPrivacy } from "@/config/tool-privacy";
import type { ToolDefinition } from "@/config/tools";

function subscribeConnection(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}

export function WorkspaceStudio({
  children,
  rail,
  tool,
}: {
  children: ReactNode;
  rail: ReactNode;
  tool: ToolDefinition;
}) {
  const [preview, setPreview] = useState<HTMLDivElement | null>(null);
  const [options, setOptions] = useState<HTMLDivElement | null>(null);
  const [railWidth, setRailWidth] = useState(208);
  const [optionsWidth, setOptionsWidth] = useState(304);
  const container = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    side: "rail" | "options";
    x: number;
    width: number;
  } | null>(null);
  const online = useSyncExternalStore(
    subscribeConnection,
    () => navigator.onLine,
    () => true,
  );
  const panelTargets = useMemo(
    () => ({ preview, options }),
    [preview, options],
  );
  const privacy = getToolPrivacy(tool.slug);
  const previewRef = useCallback(
    (element: HTMLDivElement | null) => setPreview(element),
    [],
  );
  const optionsRef = useCallback(
    (element: HTMLDivElement | null) => setOptions(element),
    [],
  );

  function resize(side: "rail" | "options", width: number) {
    const maximum = side === "rail" ? 300 : 440;
    const minimum = side === "rail" ? 208 : 248;
    const available = container.current?.clientWidth ?? 1440;
    const other = side === "rail" ? optionsWidth : railWidth;
    const next = Math.max(
      minimum,
      Math.min(maximum, available - other - 396, width),
    );
    if (side === "rail") setRailWidth(next);
    else setOptionsWidth(next);
  }

  function handleKey(
    event: KeyboardEvent<HTMLDivElement>,
    side: "rail" | "options",
  ) {
    const current = side === "rail" ? railWidth : optionsWidth;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const delta = event.key === "ArrowRight" ? 16 : -16;
      resize(side, current + (side === "rail" ? delta : -delta));
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      resize(side, event.key === "Home" ? 0 : 1000);
    }
  }

  function handleMove(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (start)
      resize(
        start.side,
        start.width +
          (event.clientX - start.x) * (start.side === "rail" ? 1 : -1),
      );
  }

  function separator(side: "rail" | "options") {
    return (
      <div
        aria-label={
          side === "rail" ? "Resize tool rail" : "Resize options panel"
        }
        aria-orientation="vertical"
        aria-valuemax={side === "rail" ? 300 : 440}
        aria-valuemin={side === "rail" ? 208 : 248}
        aria-valuenow={side === "rail" ? railWidth : optionsWidth}
        className="hidden w-2 cursor-col-resize touch-none items-center justify-center bg-zinc-100 outline-none hover:bg-red-100 focus-visible:bg-red-100 xl:flex"
        onKeyDown={(event) => handleKey(event, side)}
        onPointerDown={(event) => {
          drag.current = {
            side,
            x: event.clientX,
            width: side === "rail" ? railWidth : optionsWidth,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={handleMove}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        role="separator"
        tabIndex={0}
      >
        <span aria-hidden className="h-10 w-0.5 rounded bg-zinc-300" />
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs">
      <div
        className="workspace-studio grid min-w-0"
        ref={container}
        style={
          {
            "--rail-width": `${railWidth}px`,
            "--options-width": `${optionsWidth}px`,
          } as React.CSSProperties
        }
      >
        <aside
          aria-label="Workspace tools"
          className="min-w-0 border-b border-zinc-200 bg-zinc-50 p-3 xl:border-b-0"
        >
          {rail}
        </aside>
        {separator("rail")}
        <WorkspacePanelContext.Provider value={panelTargets}>
          <section
            aria-label="Document preview and results"
            className="min-w-0 p-4 sm:p-6"
          >
            {children}
            <div className="mt-4 min-w-0 space-y-4" ref={previewRef} />
          </section>
          {separator("options")}
          <aside
            aria-label="Tool options"
            className="min-w-0 border-t border-zinc-200 bg-zinc-50/70 p-4 xl:border-t-0"
          >
            <h2 className="mb-3 text-sm font-bold text-zinc-950">Options</h2>
            <div
              className="space-y-4 [&:has([data-workspace-options])>.workspace-options-help]:hidden"
              ref={optionsRef}
            >
              <p className="workspace-options-help text-sm leading-6 text-zinc-600">
                Add a file in the preview area to begin. Follow this tool’s
                controls to prepare your output.
              </p>
            </div>
            <details className="mt-6 border-t border-zinc-200 pt-4 text-sm leading-6 text-zinc-700">
              <summary className="cursor-pointer font-semibold text-zinc-800">
                What this tool reads and creates
              </summary>
              <p className="mt-2">{privacy?.reads}</p>
              <p className="mt-2">{privacy?.writes}</p>
            </details>
          </aside>
        </WorkspacePanelContext.Provider>
      </div>
      <div
        aria-label="Workspace status"
        className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-700"
      >
        <span className="inline-flex items-center gap-2">
          <ShieldCheck aria-hidden className="size-4 text-emerald-700" />
          Document processing on this device
        </span>
        <span>
          {online ? "Browser online" : "Browser offline"} · Files stay in this
          tab · Switch tools to clear the current tool
        </span>
      </div>
    </div>
  );
}
