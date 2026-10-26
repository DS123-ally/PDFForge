"use client";

import { useEffect } from "react";

import { runTemporaryCleanup } from "@/lib/privacy/temporary-data";
import { startNetworkDiagnostics } from "@/lib/privacy/network-diagnostics";

export function PrivacyCleanupProvider() {
  useEffect(() => {
    const stopDiagnostics = startNetworkDiagnostics();
    function handlePageHide(event: PageTransitionEvent) {
      if (event.persisted) {
        return;
      }

      runTemporaryCleanup();
    }

    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("beforeunload", runTemporaryCleanup);

    return () => {
      stopDiagnostics();
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("beforeunload", runTemporaryCleanup);
      runTemporaryCleanup();
    };
  }, []);

  return null;
}
