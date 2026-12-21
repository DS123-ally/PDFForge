import type { ReactNode } from "react";

export function EditorialTitle({ children }: { children: ReactNode }) {
  return (
    <span className="font-editorial block font-medium tracking-[-0.035em] text-balance [overflow-wrap:anywhere]">
      {children}
    </span>
  );
}
