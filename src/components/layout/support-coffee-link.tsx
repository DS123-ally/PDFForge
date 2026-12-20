import { Coffee } from "lucide-react";

import { cn } from "@/lib/utils";

const defaultCoffeeSupportUrl = "https://buymeacoffee.com/dsally";

export function getCoffeeSupportUrl(value: string | undefined) {
  if (!value?.trim()) return null;

  try {
    const url = new URL(value.trim());
    if (
      url.protocol !== "https:" ||
      !["buymeacoffee.com", "www.buymeacoffee.com"].includes(url.hostname) ||
      url.port ||
      url.username ||
      url.password ||
      !/^\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname) ||
      url.search ||
      url.hash
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

export function SupportCoffeeLink({ className }: { className?: string }) {
  const href = getCoffeeSupportUrl(
    process.env.NEXT_PUBLIC_BUY_ME_A_COFFEE_URL ?? defaultCoffeeSupportUrl,
  );
  if (!href) return null;

  return (
    <a
      className={cn(
        "focus-visible:outline-primary inline-flex min-h-10 max-w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-950 transition-colors hover:bg-amber-200 focus-visible:outline-2 focus-visible:outline-offset-2",
        className,
      )}
      href={href}
      rel="noopener noreferrer"
      target="_blank"
      title="Support PDFForge on Buy Me a Coffee (opens in a new tab)"
    >
      <Coffee aria-hidden="true" className="size-4 shrink-0" />
      <span>Buy me a coffee</span>
    </a>
  );
}
