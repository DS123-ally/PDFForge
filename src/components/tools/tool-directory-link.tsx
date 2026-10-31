"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

// Next's same-page navigation can update history without a native hashchange.
// Directory links must also reset filters, even when their URL is already active.
export function ToolDirectoryLink({
  href,
  onClick,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  return (
    <Link
      {...props}
      href={href}
      onClick={(event) => {
        onClick?.(event);
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          (props.target && props.target !== "_self") ||
          window.location.pathname !== "/tools" ||
          (href !== "/tools" && !href.startsWith("/tools#"))
        )
          return;
        event.preventDefault();
        if (window.location.pathname + window.location.hash !== href) {
          window.history.pushState(null, "", href);
        }
        window.dispatchEvent(new Event("hashchange"));
        window.requestAnimationFrame(() => {
          const anchor = href.split("#")[1];
          if (anchor) document.getElementById(anchor)?.scrollIntoView();
          else window.scrollTo({ top: 0 });
        });
      }}
    />
  );
}
