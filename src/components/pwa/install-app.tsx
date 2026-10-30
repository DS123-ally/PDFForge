"use client";

import { useState } from "react";

import { usePwaInstall } from "@/components/pwa/pwa-install-provider";
import { Button } from "@/components/ui/button";

export function InstallApp() {
  const { canInstall, install, installed, useChromeForInstall } =
    usePwaInstall();
  const [installError, setInstallError] = useState(false);

  async function handleInstall() {
    setInstallError(false);
    const result = await install();
    if (result === "error" || result === "unavailable") {
      setInstallError(true);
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
      ) : canInstall ? (
        <Button
          className="mt-4"
          onClick={() => void handleInstall()}
          type="button"
        >
          Install PDFForge
        </Button>
      ) : useChromeForInstall ? (
        <p className="mt-4 text-sm font-semibold text-amber-900" role="status">
          Samsung Internet may create an Android app that Play Protect blocks as
          outdated. Keep Play Protect on. Open this site in Chrome to install
          PDFForge, or use the tools here without installing.
        </p>
      ) : (
        <p className="mt-4 text-sm text-zinc-700" role="status">
          A one-tap install prompt is not available right now. Use your
          browser&apos;s install menu below.
        </p>
      )}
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
            Open this site in Chrome, tap the three-dot menu, choose Install and
            create shortcut, then tap Install. Some versions say Install app or
            Add to Home screen. If this link opened inside another app, first
            open it in Chrome.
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
