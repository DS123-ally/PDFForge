"use client";

import { useEffect } from "react";

import { runTemporaryCleanup } from "@/lib/privacy/temporary-data";
import { startNetworkDiagnostics } from "@/lib/privacy/network-diagnostics";

export function PrivacyCleanupProvider() {
  useEffect(() => {
    const stopDiagnostics = startNetworkDiagnostics();
    // A beforeunload prompt can be cancelled while the user is still editing.
    window.addEventListener("pagehide", runTemporaryCleanup);

    return () => {
      stopDiagnostics();
      window.removeEventListener("pagehide", runTemporaryCleanup);
      runTemporaryCleanup();
    };
  }, []);

  return null;
}
