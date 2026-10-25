"use client";

import { Button } from "@/components/ui/button";

export type ReviewDecision = "pending" | "accepted" | "rejected";

export type ReviewSuggestion = {
  category: string;
  decision: ReviewDecision;
  evidence: string;
  id: string;
  pageNumber: number;
  text: string;
};

type PiiReviewQueueProps = {
  activeId: string | null;
  matches: readonly ReviewSuggestion[];
  onDecision: (id: string, decision: ReviewDecision) => void;
  onDecisionAll: (decision: ReviewDecision) => void;
  onView: (id: string, pageNumber: number) => void;
};

export function PiiReviewQueue({
  activeId,
  matches,
  onDecision,
  onDecisionAll,
  onView,
}: PiiReviewQueueProps) {
  const pending = matches.filter(
    (match) => match.decision === "pending",
  ).length;
  const accepted = matches.filter(
    (match) => match.decision === "accepted",
  ).length;
  const rejected = matches.length - pending - accepted;
  const pages = groupMatches(matches);

  return (
    <section aria-labelledby="pii-review-title" className="mt-4">
      <h2 className="text-lg font-bold text-zinc-950" id="pii-review-title">
        PII review queue
      </h2>
      <p className="mt-1 text-sm leading-6 text-zinc-600">
        Review each suggestion before export. Detection shows a possible match;
        it does not prove ownership or find every sensitive item.
      </p>
      {matches.length === 0 ? (
        <p className="mt-4 text-sm text-zinc-600">No suggestions to review.</p>
      ) : (
        <>
          <p className="mt-3 text-sm font-semibold text-zinc-700" role="status">
            {pending} pending · {accepted} accepted · {rejected} rejected
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              disabled={pending === 0}
              onClick={() => onDecisionAll("accepted")}
              size="sm"
              type="button"
              variant="secondary"
            >
              Accept all pending
            </Button>
            <Button
              disabled={pending === 0}
              onClick={() => onDecisionAll("rejected")}
              size="sm"
              type="button"
              variant="secondary"
            >
              Reject all pending
            </Button>
          </div>
          <div className="mt-4 max-h-[32rem] space-y-5 overflow-y-auto pr-1">
            {pages.map(({ categories, pageNumber }) => (
              <section
                aria-label={`Page ${pageNumber} suggestions`}
                key={pageNumber}
              >
                <h3 className="border-b border-zinc-200 pb-1 text-sm font-bold text-zinc-950">
                  Page {pageNumber}
                </h3>
                {categories.map(({ category, suggestions }) => (
                  <div className="mt-3" key={category}>
                    <h4 className="text-xs font-bold tracking-wide text-zinc-600 uppercase">
                      {category}
                    </h4>
                    <ul className="mt-2 space-y-2">
                      {suggestions.map((match, index) => (
                        <li
                          className={`rounded-lg border p-3 text-sm ${activeId === match.id ? "border-red-400 bg-red-50" : "border-zinc-200 bg-zinc-50"}`}
                          key={match.id}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs text-zinc-500">
                                Suggestion {index + 1}
                              </p>
                              <p className="font-semibold break-all text-zinc-950">
                                {match.text}
                              </p>
                            </div>
                            <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-zinc-700 capitalize">
                              {match.decision}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-5 text-zinc-600">
                            {match.evidence}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <Button
                              aria-label={`View ${category} suggestion ${index + 1} on page ${pageNumber}`}
                              onClick={() => onView(match.id, pageNumber)}
                              size="sm"
                              type="button"
                              variant="outline"
                            >
                              View on page
                            </Button>
                            <Button
                              aria-label={`Accept ${category} suggestion ${index + 1} on page ${pageNumber}`}
                              disabled={match.decision === "accepted"}
                              onClick={() => onDecision(match.id, "accepted")}
                              size="sm"
                              type="button"
                              variant="secondary"
                            >
                              Accept
                            </Button>
                            <Button
                              aria-label={`Reject ${category} suggestion ${index + 1} on page ${pageNumber}`}
                              disabled={match.decision === "rejected"}
                              onClick={() => onDecision(match.id, "rejected")}
                              size="sm"
                              type="button"
                              variant="secondary"
                            >
                              Reject
                            </Button>
                            {match.decision !== "pending" ? (
                              <Button
                                aria-label={`Reset ${category} suggestion ${index + 1} on page ${pageNumber} to pending`}
                                onClick={() => onDecision(match.id, "pending")}
                                size="sm"
                                type="button"
                                variant="ghost"
                              >
                                Reset
                              </Button>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function groupMatches(matches: readonly ReviewSuggestion[]) {
  const pages = new Map<number, Map<string, ReviewSuggestion[]>>();
  for (const match of matches) {
    const categories = pages.get(match.pageNumber) ?? new Map();
    const suggestions = categories.get(match.category) ?? [];
    suggestions.push(match);
    categories.set(match.category, suggestions);
    pages.set(match.pageNumber, categories);
  }
  return [...pages.entries()]
    .sort(([left], [right]) => left - right)
    .map(([pageNumber, categories]) => ({
      pageNumber,
      categories: [...categories.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([category, suggestions]) => ({ category, suggestions })),
    }));
}
