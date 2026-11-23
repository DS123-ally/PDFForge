import type { ReactNode } from "react";

export function EditorialTitle({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  if (typeof children !== "string") return <>{children}</>;

  const lastSpace = children.lastIndexOf(" ");
  if (lastSpace < 0) return <>{children}</>;

  return (
    <>
      {children.slice(0, lastSpace + 1)}
      <span className={className ?? "font-editorial font-normal italic"}>
        {children.slice(lastSpace + 1)}
      </span>
    </>
  );
}
