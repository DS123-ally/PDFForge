"use client";

import { Smartphone } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { usePwaInstall } from "@/components/pwa/pwa-install-provider";
import { buttonStyles } from "@/components/ui/button";

const installLinkStyles =
  "focus-visible:outline-primary inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-sm text-sm font-medium text-zinc-600 hover:text-zinc-950 hover:underline focus-visible:outline-2";

export function InstallPwaButton() {
  const { install, installed, useChromeForInstall } = usePwaInstall();
  const [showInstructions, setShowInstructions] = useState(false);

  async function handleInstall() {
    const result = await install();
    if (result === "unavailable" || result === "error") {
      setShowInstructions(true);
    }
  }

  return (
    <>
      {installed ? (
        <Link className={installLinkStyles} href="/offline#install">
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
          {useChromeForInstall ? (
            <p className="mt-3 font-semibold text-amber-900">
              Samsung Internet may create an Android app that Play Protect
              blocks as outdated. Keep Play Protect on. Open this site in Chrome
              to install PDFForge, or continue using it in this browser.
            </p>
          ) : null}
          <p className="mt-3">
            <strong>iPhone or iPad:</strong> Open this site in Safari, tap
            Share, then Add to Home Screen and Add.
          </p>
          <p className="mt-2">
            <strong>Android:</strong> Open this site in Chrome, tap the
            three-dot menu, then Install and create shortcut → Install. Some
            versions say Install app or Add to Home screen.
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
