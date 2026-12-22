import { ArrowUpRight, FileStack } from "lucide-react";
import Link from "next/link";

import { toolIcons } from "@/components/tools/tool-icons";
import { FavoriteToolButton } from "@/components/tools/favorite-tools";
import type { ToolDefinition } from "@/config/tools";
import { getToolHref } from "@/lib/privacy/tool-location";
import { cn } from "@/lib/utils";

export function ToolCard({
  className,
  tool,
  showFavorite = false,
}: {
  className?: string;
  tool: ToolDefinition;
  showFavorite?: boolean;
}) {
  const Icon = toolIcons[tool.slug] ?? FileStack;

  const card = (
    <Link
      className={cn(
        "group border-border focus-visible:outline-primary relative flex min-h-44 flex-col justify-between rounded-2xl border bg-white p-5 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-xs focus-visible:outline-2",
        className,
      )}
      href={getToolHref(tool.slug)}
    >
      <div>
        <div className="flex items-center justify-between">
          <span className="group-hover:bg-primary grid size-9 place-items-center rounded-xl bg-zinc-100 text-zinc-900 ring-1 ring-zinc-200/80 transition-colors group-hover:text-white">
            <Icon aria-hidden="true" className="size-4" />
          </span>
          <span
            className={cn(
              "rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-700",
              showFavorite && "mr-10",
            )}
          >
            {tool.category}
          </span>
        </div>

        <h3 className="group-hover:text-primary mt-4 text-base font-semibold tracking-tight text-zinc-950 transition-colors">
          {tool.title}
        </h3>
        <p className="mt-1 text-sm leading-6 text-zinc-700">
          {tool.shortDescription}
        </p>
      </div>

      <div className="text-primary mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 text-sm font-semibold">
        <span>Open tool</span>
        <ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </div>
    </Link>
  );
  return showFavorite ? (
    <div className="relative grid">
      {card}
      <div className="absolute top-4 right-3">
        <FavoriteToolButton slug={tool.slug} />
      </div>
    </div>
  ) : (
    card
  );
}
