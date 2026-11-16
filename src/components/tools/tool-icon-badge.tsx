import { FileStack } from "lucide-react";

import { toolIcons } from "@/components/tools/tool-icons";
import { cn } from "@/lib/utils";

export const selectedToolClassName = "border-stone-300/70 bg-stone-200/65";

export function ToolIconBadge({
  slug,
  selected = false,
  compact = false,
}: {
  slug: string;
  selected?: boolean;
  compact?: boolean;
}) {
  const Icon = toolIcons[slug] ?? FileStack;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center border text-stone-700 transition-colors group-hover:border-stone-400/50 group-hover:bg-stone-300/60 group-focus-visible:border-stone-400/50 group-focus-visible:bg-stone-300/60",
        compact ? "size-8 rounded-lg" : "size-10 rounded-xl",
        selected
          ? "border-stone-400/50 bg-stone-300/60"
          : "border-stone-300/70 bg-stone-100/60",
      )}
    >
      <Icon className={compact ? "size-4" : "size-5"} strokeWidth={1.7} />
    </span>
  );
}
