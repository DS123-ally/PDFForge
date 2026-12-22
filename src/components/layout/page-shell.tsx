import type { ReactNode } from "react";

import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { ChristmasWeekStrip } from "@/components/layout/christmas-week-strip";
import {
  BreadcrumbData,
  type BreadcrumbPage,
} from "@/components/seo/breadcrumb-data";
import { getChristmasWeekDay } from "@/lib/christmas-week";

export function PageShell({
  children,
  footer = "full",
  breadcrumb,
}: {
  children: ReactNode;
  footer?: "full" | "compact" | "home";
  breadcrumb?: BreadcrumbPage;
}) {
  return (
    <div
      className="bg-background text-foreground flex min-h-screen flex-col"
      data-page-shell
    >
      <a
        className="sr-only z-50 rounded-md bg-white px-4 py-3 font-bold focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:outline-2 focus:outline-red-600"
        href="#main-content"
      >
        Skip to content
      </a>
      <SiteHeader />
      {footer === "home" && (
        <ChristmasWeekStrip initialDay={getChristmasWeekDay(new Date())} />
      )}
      {breadcrumb && <BreadcrumbData page={breadcrumb} />}
      <div className="flex-1">{children}</div>
      <SiteFooter variant={footer} />
    </div>
  );
}
