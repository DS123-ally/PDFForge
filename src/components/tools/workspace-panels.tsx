"use client";

import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const WorkspacePanelContext = createContext<{
  preview: HTMLDivElement | null;
  options: HTMLDivElement | null;
} | null>(null);

// The same tool works inline on its public page and in the workspace panels.
export function WorkspacePreview({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const panels = useContext(WorkspacePanelContext);
  const content = (
    <div className={className} data-workspace-preview>
      {children}
    </div>
  );
  return panels?.preview ? createPortal(content, panels.preview) : content;
}

export function WorkspaceOptions({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const panels = useContext(WorkspacePanelContext);
  const content = (
    <div className={className} data-workspace-options>
      {children}
    </div>
  );
  return panels?.options ? createPortal(content, panels.options) : content;
}
