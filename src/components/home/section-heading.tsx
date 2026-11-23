import type { ReactNode } from "react";

export function SectionHeading({
  align = "center",
  children,
  eyebrow,
  id,
  title,
}: {
  align?: "center" | "start";
  children: ReactNode;
  eyebrow: string;
  id: string;
  title: string;
}) {
  const centered = align === "center";
  const lastSpace = title.lastIndexOf(" ");
  const titleLead = lastSpace < 0 ? "" : title.slice(0, lastSpace + 1);
  const titleAccent = lastSpace < 0 ? title : title.slice(lastSpace + 1);

  return (
    <div className={centered ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <span className="text-xs font-medium tracking-wide text-zinc-500">
        {eyebrow}
      </span>
      <h2
        className="mt-4 text-3xl leading-[1.1] font-normal tracking-[-0.045em] text-balance text-zinc-950 sm:text-4xl md:text-5xl"
        id={id}
      >
        {titleLead}
        <span className="font-editorial font-normal italic">{titleAccent}</span>
      </h2>
      <p className="mt-3 text-sm leading-6 text-zinc-600 sm:text-base">
        {children}
      </p>
    </div>
  );
}
