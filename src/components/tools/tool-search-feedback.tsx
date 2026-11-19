import { X } from "lucide-react";

import { tools } from "@/config/tools";

export function ToolSearchFeedback({
  count,
  filtered,
  onClear,
}: {
  count: number;
  filtered: boolean;
  onClear: () => void;
}) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-zinc-600" role="status" aria-atomic="true">
        {filtered
          ? `${count} of ${tools.length} tools match`
          : `${tools.length} tools available`}
      </p>
      {filtered ? (
        <button
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
          onClick={onClear}
          type="button"
        >
          <X aria-hidden="true" className="size-4" />
          Clear filters
        </button>
      ) : null}
    </div>
  );
}
