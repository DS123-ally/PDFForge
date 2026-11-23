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
  const words = title.split(" ");
  const titleLead = words.length < 3 ? title : words.slice(0, -2).join(" ");
  const titleAccent = words.length < 3 ? "" : words.slice(-2).join(" ");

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
        {titleAccent ? (
          <>
            {" "}
            <span className="font-editorial font-normal italic">
              {titleAccent}
            </span>
          </>
        ) : null}
      </h2>
      <p className="mt-3 text-sm leading-6 text-zinc-600 sm:text-base">
        {children}
      </p>
    </div>
  );
}
