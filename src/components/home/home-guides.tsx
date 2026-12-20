import Link from "next/link";

import { SectionHeading } from "@/components/home/section-heading";
import { guides } from "@/config/guides";

export function HomeGuides() {
  return (
    <section
      aria-labelledby="guides-title"
      className="border-border/80 border-t bg-white px-5 py-20 sm:px-8 sm:py-24"
    >
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow="PDF privacy guides"
          id="guides-title"
          title="Prepare sensitive PDFs before sharing"
        >
          Learn how to remove hidden metadata, redact private information, and
          check the exported document before sending it.
        </SectionHeading>
        <ul className="mt-10 grid gap-6 md:grid-cols-3">
          {guides.map((guide) => (
            <li
              className="rounded-2xl border border-zinc-200 p-6"
              key={guide.slug}
            >
              <p className="text-xs text-zinc-500">{guide.readingTime}</p>
              <h3 className="mt-3 text-xl font-semibold text-zinc-950">
                <Link
                  className="hover:text-red-700 hover:underline"
                  href={`/guides/${guide.slug}`}
                >
                  {guide.title}
                </Link>
              </h3>
              <p className="mt-3 text-sm leading-6 text-zinc-600">
                {guide.metaDescription}
              </p>
            </li>
          ))}
        </ul>
        <Link
          className="mt-6 inline-block font-semibold text-red-700 hover:underline"
          href="/guides"
        >
          Browse PDF privacy guides
        </Link>
      </div>
    </section>
  );
}
