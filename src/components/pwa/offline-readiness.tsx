"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { offlineCommand, type OfflineStatus } from "@/lib/pwa/offline-client";

export function OfflineReadiness() {
  const [status, setStatus] = useState<OfflineStatus | null>(null);
  const [includeOcr, setIncludeOcr] = useState(true);
  const [includeOffice, setIncludeOffice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Checking saved app assets…");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void offlineCommand("OFFLINE_STATUS")
      .then((result) => {
        if (!cancelled) {
          setStatus(result);
          setMessage("");
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setMessage("");
          setError(
            reason instanceof Error
              ? reason.message
              : "Offline status is unavailable.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function run(
    type: "OFFLINE_STATUS" | "PREPARE_OFFLINE" | "REMOVE_OFFLINE",
  ) {
    setBusy(true);
    setError("");
    setMessage(
      type === "PREPARE_OFFLINE"
        ? "Saving and verifying app assets…"
        : "Checking saved assets…",
    );
    try {
      const result = await offlineCommand(type, {
        includeOcr,
        includeOffice,
        verify: true,
        onProgress: (done, total) =>
          setMessage(`Saving app assets: ${done} of ${total}`),
      });
      setStatus(result);
      setMessage(
        type === "REMOVE_OFFLINE"
          ? "Prepared offline assets removed. The public shell and automatically cached assets may remain."
          : "Saved assets checked.",
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Offline setup failed. Retry when connected.",
      );
      setStatus(await offlineCommand("OFFLINE_STATUS").catch(() => null));
      setMessage("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label="Offline readiness"
      className="mt-5 border-t border-zinc-200 pt-5"
    >
      <h3 className="font-bold text-zinc-950">Offline readiness</h3>
      <p
        className="mt-2 text-sm leading-6 text-zinc-700"
        data-testid="offline-app-status"
      >
        {status?.appReady
          ? "Saved workspace ready offline"
          : "Full workspace not prepared for offline use"}
      </p>
      <p className="text-sm text-zinc-700" data-testid="offline-ocr-status">
        {status?.ocrReady
          ? "English OCR ready offline"
          : "English OCR not prepared for offline use"}
      </p>
      {status?.missing ? (
        <p className="mt-2 text-sm text-amber-900">
          {status.missing} saved assets are missing or invalid. Prepare offline
          again to repair them.
        </p>
      ) : null}
      <p className="text-sm text-zinc-700">
        {status?.officeReady
          ? "Office layout ready offline"
          : "Office layout not prepared for offline use"}
      </p>
      {status?.updateAvailable ? (
        <p className="mt-2 text-sm text-amber-900">
          A newer app version is available. Prepare offline again before
          disconnecting.
        </p>
      ) : null}
      {status?.revision ? (
        <p className="mt-2 text-xs text-zinc-600">
          Saved version {status.revision} ·{" "}
          {(status.bytes / 1024 / 1024).toFixed(1)} MB · prepared{" "}
          {new Date(status.preparedAt!).toLocaleString()}
        </p>
      ) : null}
      <p className="mt-3 text-sm leading-6 text-zinc-600">
        Prepare while connected to save the workspace, tools, fonts and workers.
        English OCR and Office layout are optional. Only public app assets are
        saved; documents, outputs and passwords are excluded. Browser storage
        can be cleared or evicted. Check saved assets before disconnecting and
        prepare again after an app update.
      </p>
      <label className="mt-3 flex min-h-11 items-center gap-2 text-sm">
        <input
          checked={includeOcr}
          disabled={busy}
          onChange={(event) => setIncludeOcr(event.target.checked)}
          type="checkbox"
        />
        Include English OCR for offline use
      </label>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={includeOffice}
          disabled={busy}
          onChange={(event) => setIncludeOffice(event.target.checked)}
        />
        Include Office layout for offline use (about 80 MB)
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          disabled={busy}
          onClick={() => void run("PREPARE_OFFLINE")}
          size="sm"
          type="button"
        >
          Prepare offline
        </Button>
        <Button
          disabled={busy}
          onClick={() => void run("OFFLINE_STATUS")}
          size="sm"
          type="button"
          variant="secondary"
        >
          Check saved assets
        </Button>
        <Button
          disabled={busy || !status?.revision}
          onClick={() => void run("REMOVE_OFFLINE")}
          size="sm"
          type="button"
          variant="ghost"
        >
          Remove offline assets
        </Button>
      </div>
      <p
        aria-live="polite"
        className="mt-3 text-sm text-zinc-700"
        role="status"
      >
        {message}
      </p>
      {error ? (
        <p className="mt-2 text-sm text-red-800" role="alert">
          {error}
        </p>
      ) : null}
      <a
        className="mt-2 inline-block text-sm font-semibold underline"
        href="/workspace"
      >
        Open saved workspace
      </a>
    </section>
  );
}
