import type { ReactNode } from "react";

import { ToolCard } from "@/components/tools/tool-card";
import { BetaBadge } from "@/components/ui/beta-badge";
import { toolCollections, type ToolDefinition } from "@/config/tools";
import { cn } from "@/lib/utils";

export function ToolCollections({
  tools,
  renderTool = (tool) => <ToolCard tool={tool} />,
  gridClassName,
}: {
  tools: readonly ToolDefinition[];
  renderTool?: (tool: ToolDefinition) => ReactNode;
  gridClassName?: string;
}) {
  const visibleSlugs = new Set(tools.map((tool) => tool.slug));

  return (
    <div className="space-y-12">
      {toolCollections.map((collection) => {
        const entries = collection.tools.filter((tool) =>
          visibleSlugs.has(tool.slug),
        );
        if (!entries.length) return null;

        return (
          <section
            aria-labelledby={`${collection.id}-title`}
            className="scroll-mt-28"
            id={collection.id}
            key={collection.id}
          >
            <div className="flex flex-wrap items-center gap-3">
              <h2
                className="text-2xl font-semibold tracking-tight text-zinc-950"
                id={`${collection.id}-title`}
              >
                {collection.title}
              </h2>
              {collection.beta ? <BetaBadge /> : null}
              <span className="rounded-full bg-zinc-100 px-3 py-1 text-sm font-medium text-zinc-600">
                {entries.length} {entries.length === 1 ? "tool" : "tools"}
              </span>
            </div>
            <p className="mt-2 max-w-2xl text-base leading-7 text-zinc-600">
              {collection.description}
            </p>
            <ul
              className={cn(
                "mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4",
                gridClassName,
              )}
            >
              {entries.map((tool) => (
                <li className="grid min-w-0" key={tool.slug}>
                  {renderTool(tool)}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
