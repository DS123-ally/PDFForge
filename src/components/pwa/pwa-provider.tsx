"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { clearDevelopmentAppCache } from "@/lib/pwa/development-cache";

export function PwaProvider() {
  const [updateWorker, setUpdateWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      let cancelled = false;
      void (async () => {
        const reload = await clearDevelopmentAppCache({
          serviceWorker: navigator.serviceWorker,
          cacheStorage: window.caches,
          origin: window.location.origin,
        });
        if (reload && !cancelled) window.location.reload();
      })().catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }
    if (
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }

    let cancelled = false;

    async function register() {
      const registration = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      });

      if (cancelled) {
        return;
      }
      if (registration.waiting) setUpdateWorker(registration.waiting);

      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        if (!worker) {
          return;
        }

        worker.addEventListener("statechange", () => {
          if (
            worker.state === "installed" &&
            navigator.serviceWorker.controller
          ) {
            setUpdateWorker(worker);
          }
        });
      });
    }

    // The readiness panel exposes unavailable/failed setup without logging URLs.
    void register().catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, []);

  if (!updateWorker) {
    return null;
  }

  return (
    <div className="fixed right-4 bottom-20 z-50 max-w-sm md:bottom-4">
      <Toast
        message="A new PDFForge version is ready. Reload to update the app shell. Documents are never cached."
        onDismiss={() => setUpdateWorker(null)}
        tone="success"
      />
      <Button
        className="mt-3 w-full"
        onClick={() => {
          navigator.serviceWorker.addEventListener(
            "controllerchange",
            () => window.location.reload(),
            { once: true },
          );
          updateWorker.postMessage("SKIP_WAITING");
        }}
        type="button"
      >
        Reload app
      </Button>
    </div>
  );
}
