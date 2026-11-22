"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { FormatLogo, formatLogos } from "@/components/home/format-logos";
import { cn } from "@/lib/utils";

const formatGroups = [
  {
    name: "Documents",
    formats: [
      "PDF",
      "DOCX",
      "MD / MARKDOWN",
      "HTML (export only)",
      "TXT (export only)",
    ],
  },
  { name: "Spreadsheets", formats: ["XLSX", "CSV"] },
  { name: "Slides", formats: ["PPTX"] },
  { name: "Images", formats: ["JPG / JPEG", "PNG"] },
];

export function HomeFormats() {
  const [expanded, setExpanded] = useState(false);

  return (
    <section
      aria-labelledby="formats-title"
      className="mt-16 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 sm:gap-x-5 sm:gap-y-3"
    >
      <h2
        id="formats-title"
        className="text-xs font-semibold tracking-wider text-zinc-600 uppercase sm:col-span-2 sm:text-center"
      >
        Supported file formats
      </h2>
      <div className="col-span-2 col-start-1 row-start-2 min-w-0 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)] motion-reduce:[mask-image:none] sm:col-span-1">
        <div
          className="format-flow flex w-max motion-reduce:w-full motion-reduce:flex-wrap motion-reduce:justify-center"
          data-paused={expanded}
        >
          {[0, 1].map((copy) => (
            <ul
              aria-hidden={copy === 1}
              className={cn(
                "flex shrink-0 items-center gap-3 pr-3",
                copy === 0 &&
                  "motion-reduce:w-full motion-reduce:flex-wrap motion-reduce:justify-center motion-reduce:pr-0",
                copy === 1 && "motion-reduce:hidden",
              )}
              key={copy}
            >
              {formatLogos.map((format) => (
                <li
                  className="border-border/80 inline-flex items-center gap-2 rounded-full border bg-white px-3 py-1.5 text-xs font-medium whitespace-nowrap text-zinc-700 shadow-2xs"
                  key={format.name}
                >
                  <FormatLogo
                    className="size-5 rounded-md [&>svg]:size-4"
                    name={format.name}
                  />
                  <span>{format.name}</span>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
      <button
        aria-controls="format-directory"
        aria-expanded={expanded}
        className="col-start-2 row-start-1 inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 sm:row-start-2"
        onClick={() => setExpanded(!expanded)}
        type="button"
      >
        {expanded ? "Hide formats" : "See all formats"}
        <ChevronDown
          aria-hidden="true"
          className={cn("size-4 shrink-0", expanded && "rotate-180")}
        />
      </button>
      <div
        className="col-span-2 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5"
        hidden={!expanded}
        id="format-directory"
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-5 md:grid-cols-4">
          {formatGroups.map((group) => (
            <div key={group.name}>
              <h3 className="text-sm font-semibold text-zinc-900">
                {group.name}
              </h3>
              <ul
                aria-label={group.name}
                className="mt-2 space-y-1 text-sm leading-5 text-zinc-600"
              >
                {group.formats.map((format) => (
                  <li key={format}>{format}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
