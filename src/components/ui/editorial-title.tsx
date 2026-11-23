import type { ReactNode } from "react";

export function EditorialTitle({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  if (typeof children !== "string") return <>{children}</>;

  const words = children.split(" ");
  if (words.length < 3) return <>{children}</>;
  const lead = words.slice(0, -2).join(" ");
  const accent = words.slice(-2).join(" ");

  return (
    <>
      {lead}{" "}
      <span className={className ?? "font-editorial font-normal italic"}>
        {accent}
      </span>
    </>
  );
}
