"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function InstallApp() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(
    null,
  );
  const [installed, setInstalled] = useState(false);
  const [installError, setInstallError] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)");
    const appleStandalone = navigator as Navigator & { standalone?: boolean };
    const updateInstalled = () =>
      setInstalled(standalone.matches || appleStandalone.standalone === true);
    const onInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
    };

    updateInstalled();
    standalone.addEventListener("change", updateInstalled);
    window.addEventListener("beforeinstallprompt", onInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      standalone.removeEventListener("change", updateInstalled);
      window.removeEventListener("beforeinstallprompt", onInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (!installPrompt) return;
    setInstallError(false);
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } catch {
      setInstallError(true);
    } finally {
      setInstallPrompt(null);
    }
  }

  return (
    <section
      aria-labelledby="install-app-title"
      className="rounded-2xl border border-zinc-200 bg-white p-6"
      id="install"
    >
      <h2 className="text-2xl font-bold text-zinc-950" id="install-app-title">
        Install PDFForge on your device
      </h2>
      <p className="mt-3 text-sm leading-6">
        Open PDFForge over HTTPS in your browser. You can use every supported
        tool without installing it; installation adds an app icon for quick
        access. There is no app file to download. Files stay in the browser or
        installed app where you selected them.
      </p>
      {installed ? (
        <p
          className="mt-4 text-sm font-semibold text-emerald-700"
          role="status"
        >
          PDFForge is open as an installed app.
        </p>
      ) : installPrompt ? (
        <Button className="mt-4" onClick={() => void install()} type="button">
          Install PDFForge
        </Button>
      ) : null}
      {installError ? (
        <p className="mt-3 text-sm text-amber-900" role="alert">
          The install prompt was unavailable. Use your browser menu instead.
        </p>
      ) : null}
      <div className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
        <div className="rounded-xl bg-zinc-50 p-4">
          <h3 className="font-bold text-zinc-950">iPhone and iPad</h3>
          <p className="mt-1">
            Open this site in Safari, tap Share, choose Add to Home Screen, then
            tap Add. If this link opened inside another app, first open it in
            Safari.
          </p>
        </div>
        <div className="rounded-xl bg-zinc-50 p-4">
          <h3 className="font-bold text-zinc-950">Android</h3>
          <p className="mt-1">
            Open this site in Chrome, tap the three-dot menu, then choose
            Install app or Add to Home screen. If this link opened inside
            another app, first open it in Chrome.
          </p>
        </div>
        <div className="rounded-xl bg-zinc-50 p-4 sm:col-span-2">
          <h3 className="font-bold text-zinc-950">Mac, Windows and Linux</h3>
          <p className="mt-1">
            Use the install option in Chrome or Edge. On a Mac, Safari also
            offers Add to Dock. Firefox users can continue in the browser.
          </p>
        </div>
      </div>
    </section>
  );
}
