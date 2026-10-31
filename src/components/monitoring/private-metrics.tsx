"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

import { safePageView, safeWebVital } from "@/lib/monitoring/safe-metrics-url";

export function PrivateMetrics() {
  return (
    <>
      <Analytics
        beforeSend={(event: BeforeSendEvent) => {
          return safePageView(event, window.location.origin);
        }}
        debug={false}
      />
      <SpeedInsights
        beforeSend={(event) => {
          return safeWebVital(event, window.location.origin);
        }}
        debug={false}
      />
    </>
  );
}
