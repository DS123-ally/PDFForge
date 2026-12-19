import type { ReactNode } from "react";

import { EditorialTitle } from "@/components/ui/editorial-title";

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

  return (
    <div className={centered ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <span className="text-primary text-sm font-semibold">{eyebrow}</span>
      <h2
        className="mt-2 text-[clamp(2rem,4vw,3rem)] leading-[1.12] text-zinc-950"
        id={id}
      >
        <EditorialTitle>{title}</EditorialTitle>
      </h2>
      <p className="mt-3 text-base leading-7 text-pretty text-zinc-600">
        {children}
      </p>
    </div>
  );
}
