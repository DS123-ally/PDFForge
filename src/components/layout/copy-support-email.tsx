"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function CopySupportEmail({
  address,
  className,
}: {
  address: string;
  className: string;
}) {
  const [status, setStatus] = useState<
    "idle" | "copying" | "copied" | "manual"
  >("idle");
  const manualAddress = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (status === "manual") manualAddress.current?.focus();
    if (status !== "copied") return;
    const timer = window.setTimeout(() => setStatus("idle"), 3000);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function copyAddress() {
    if (status === "copying") return;
    setStatus("copying");
    try {
      await navigator.clipboard.writeText(address);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }

  const Icon = status === "copied" ? Check : Copy;
  return (
    <>
      <button
        aria-disabled={status === "copying"}
        className={`${className} cursor-pointer gap-1.5`}
        onClick={copyAddress}
        type="button"
      >
        <Icon aria-hidden="true" className="size-4 shrink-0" />
        {status === "copied" ? "Email address copied" : "Copy email address"}
      </button>
      <span
        className={
          status === "manual" ? "basis-full text-sm text-zinc-700" : "sr-only"
        }
        role="status"
      >
        {status === "copied"
          ? "Email address copied."
          : status === "manual"
            ? "Copy the address below manually."
            : ""}
      </span>
      {status === "manual" && (
        <input
          aria-label="Support email address"
          className="focus-visible:outline-primary my-1 min-h-11 w-64 max-w-full min-w-0 rounded-md border border-zinc-300 bg-white px-2 text-base text-zinc-900 focus-visible:outline-2"
          onFocus={(event) => event.currentTarget.select()}
          readOnly
          ref={manualAddress}
          type="text"
          value={address}
        />
      )}
    </>
  );
}
