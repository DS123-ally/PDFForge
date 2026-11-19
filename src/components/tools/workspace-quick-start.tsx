import { ToolIconBadge } from "@/components/tools/tool-icon-badge";
import { getTool } from "@/config/tools";
import { getWorkspaceHref } from "@/lib/privacy/tool-location";

const quickTasks = [
  { slug: "merge-pdf", label: "Combine PDFs", detail: "Bring files together" },
  {
    slug: "compress-pdf",
    label: "Reduce file size",
    detail: "Make a smaller copy",
  },
  {
    slug: "annotate-pdf",
    label: "Sign a document",
    detail: "Add a visual signature",
  },
  {
    slug: "images-to-pdf",
    label: "Photos to PDF",
    detail: "Arrange JPG and PNG images",
  },
] as const;

export function WorkspaceQuickStart() {
  return (
    <section aria-labelledby="quick-start-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="quick-start-title"
          className="text-lg font-semibold text-zinc-950"
        >
          What would you like to do?
        </h2>
        <p className="text-sm text-zinc-600">Start with a common task</p>
      </div>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {quickTasks.map(({ slug, label, detail }) => (
          <li className="min-w-0" key={slug}>
            <a
              aria-label={`${label} with ${getTool(slug)?.title}`}
              className="flex h-full min-h-24 items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs transition-colors hover:border-stone-300 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500"
              href={getWorkspaceHref(slug)}
            >
              <ToolIconBadge compact slug={slug} />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-zinc-950">
                  {label}
                </span>
                <span className="mt-1 block text-sm leading-5 text-stone-600">
                  {detail}
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
