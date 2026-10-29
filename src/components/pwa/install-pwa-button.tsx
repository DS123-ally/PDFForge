"use client";

import { Smartphone } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { buttonStyles } from "@/components/ui/button";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function InstallPwaButton() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(
    null,
  );
  const [installed, setInstalled] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia?.("(display-mode: standalone)");
    const appleStandalone = navigator as Navigator & { standalone?: boolean };
    const updateInstalled = () =>
      setInstalled(Boolean(standalone?.matches || appleStandalone.standalone));
    const onInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
    };

    updateInstalled();
    standalone?.addEventListener("change", updateInstalled);
    window.addEventListener("beforeinstallprompt", onInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      standalone?.removeEventListener("change", updateInstalled);
      window.removeEventListener("beforeinstallprompt", onInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function handleInstall() {
    if (!installPrompt) {
      setShowInstructions(true);
      return;
    }

    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } catch {
      setShowInstructions(true);
    } finally {
      setInstallPrompt(null);
    }
  }

  return (
    <>
      {installed ? (
        <Link
          className={buttonStyles("secondary", "lg")}
          href="/offline#install"
        >
          <Smartphone aria-hidden="true" className="size-4" />
          <span>Offline setup</span>
        </Link>
      ) : (
        <button
          aria-controls={
            showInstructions ? "home-install-instructions" : undefined
          }
          aria-expanded={showInstructions}
          className={buttonStyles("secondary", "lg")}
          onClick={() => void handleInstall()}
          type="button"
        >
          <Smartphone aria-hidden="true" className="size-4" />
          <span>Install PDFForge</span>
        </button>
      )}
      {showInstructions && !installed ? (
        <div
          className="order-last w-full rounded-2xl border border-zinc-200 bg-white p-4 text-left text-sm text-zinc-700 shadow-sm sm:max-w-xl"
          id="home-install-instructions"
          role="status"
        >
          <p className="font-semibold text-zinc-950">
            Add PDFForge to your home screen
          </p>
          <p className="mt-1">
            The app installs through your browser; there is no file to download.
          </p>
          <p className="mt-3">
            <strong>iPhone or iPad:</strong> Open this site in Safari, tap
            Share, then Add to Home Screen and Add.
          </p>
          <p className="mt-2">
            <strong>Android:</strong> Open this site in Chrome, tap the
            three-dot menu, then Install app or Add to Home screen.
          </p>
          <p className="mt-2">
            If you opened this link inside another app, first open it in Safari
            or Chrome.
          </p>
          <Link
            className="mt-3 inline-block font-semibold underline"
            href="/offline#install"
          >
            More installation and offline steps
          </Link>
        </div>
      ) : null}
    </>
  );
}
