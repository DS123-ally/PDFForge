"use client";

import { Button } from "@/components/ui/button";
import { createDownload } from "@/lib/files/create-download";
import type {
  OutputCheckReport,
  OutputCheckStatus,
} from "@/lib/pdf/output-check-report";

const statusLabels: Record<OutputCheckStatus, string> = {
  failed: "Failed",
  not_checked: "Not checked",
  passed: "Passed",
};

const statusClasses: Record<OutputCheckStatus, string> = {
  failed: "bg-red-100 text-red-900",
  not_checked: "bg-amber-100 text-amber-950",
  passed: "bg-emerald-100 text-emerald-900",
};

export function OutputCheckReportPanel({
  report,
}: {
  report: OutputCheckReport;
}) {
  return (
    <section className="mt-5 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-left">
      <h3 className="text-sm font-black text-zinc-950">Local output checks</h3>
      <p className="mt-2 text-sm leading-6 text-zinc-700">
        These results describe only the checks listed below. They do not prove
        that all sensitive information was detected. Inspect the downloaded
        pages before sharing.
      </p>
      <ul className="mt-4 space-y-3">
        {report.checks.map((check) => (
          <li
            className="rounded-lg border border-zinc-200 bg-white p-3"
            key={check.id}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-zinc-950">
                {check.label}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-bold ${statusClasses[check.status]}`}
              >
                {statusLabels[check.status]}
              </span>
            </div>
            <p className="mt-1 text-sm leading-6 text-zinc-700">
              {check.detail}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs break-all text-zinc-600">
        Output SHA-256: {report.output.sha256 ?? "Not checked"}
      </p>
      <Button
        className="mt-4"
        onClick={() =>
          createDownload(
            new Blob([`${JSON.stringify(report, null, 2)}\n`], {
              type: "application/json",
            }),
            { filename: "pdfforge-output-check.json" },
          )
        }
        size="sm"
        type="button"
        variant="secondary"
      >
        Download check report JSON
      </Button>
      <p className="mt-2 text-sm text-zinc-700">
        The optional report contains no filenames or matched text.
      </p>
    </section>
  );
}
