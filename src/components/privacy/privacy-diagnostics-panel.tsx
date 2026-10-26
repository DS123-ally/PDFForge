"use client";

import { useSyncExternalStore } from "react";

import { OfflineReadiness } from "@/components/pwa/offline-readiness";
import {
  getNetworkDiagnostics,
  getServerNetworkDiagnostics,
  subscribeNetworkDiagnostics,
} from "@/lib/privacy/network-diagnostics";

export function PrivacyDiagnosticsPanel() {
  const state = useSyncExternalStore(
    subscribeNetworkDiagnostics,
    getNetworkDiagnostics,
    getServerNetworkDiagnostics,
  );
  return (
    <details
      className="my-5 rounded-2xl border border-zinc-200 bg-zinc-50 p-4"
      data-testid="privacy-diagnostics"
    >
      <summary className="min-h-7 cursor-pointer text-sm font-bold text-zinc-950">
        Privacy and offline checks
      </summary>
      <p className="mt-3 text-sm leading-6 text-zinc-700">
        Document processing runs locally in supported PDFForge workflows. This
        panel is a diagnostic view; it cannot prove that no data left the
        device.
      </p>
      <h3 className="mt-4 font-bold text-zinc-950">
        Observed resource activity
      </h3>
      <p className="mt-2 text-sm text-zinc-700">
        {state.total} observations in this page session · {state.unexpected}{" "}
        need inspection
      </p>
      {!state.supported ? (
        <p className="mt-2 text-sm text-amber-900">
          Resource timing is unavailable in this browser. Use the independent
          checks below.
        </p>
      ) : null}
      <p className="mt-2 text-xs leading-5 text-zinc-600">
        Page timing and the active service worker report different surfaces and
        may observe the same request. Worker activity can be incomplete;
        WebSockets, request bodies and extensions are outside this view. The
        latest 60 sanitized observations stay in memory only. URLs, filenames,
        query strings, document content and byte counts are not recorded here.
      </p>
      <ul
        className="mt-3 max-h-48 space-y-1 overflow-y-auto text-xs text-zinc-700"
        aria-label="Sanitized request observations"
      >
        {state.observations
          .slice()
          .reverse()
          .map((item) => (
            <li key={item.id}>
              #{item.id} · {item.label} ·{" "}
              {item.sameOrigin ? "same site" : "other origin"} · {item.source}
              {item.expected ? "" : " · inspect in DevTools"}
            </li>
          ))}
      </ul>
      <details className="mt-4 text-sm text-zinc-700">
        <summary className="cursor-pointer font-semibold">
          Verify independently in DevTools
        </summary>
        <ol className="mt-3 list-decimal space-y-2 pl-5">
          <li>
            Use a clean browser profile and synthetic documents. Open Network in
            DevTools and enable Preserve log.
          </li>
          <li>
            Prepare offline below. Switch Network to Offline, then reload the
            saved workspace and select a new file.
          </li>
          <li>
            Inspect, redact, run output checks and download. Inspect failed
            requests and request payloads, including worker requests. A
            same-site request can still transmit data.
          </li>
          <li>
            Inspect Application or Storage. Cache Storage should contain public
            app assets and setup records only. Document recovery and content
            telemetry are disabled; recipe settings are saved only after opt-in.
          </li>
        </ol>
      </details>
      <OfflineReadiness />
    </details>
  );
}
