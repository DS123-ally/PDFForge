"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type MouseEvent } from "react";

import { buttonStyles } from "@/components/ui/button";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function InstallPwaButton() {
  const router = useRouter();
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(
    null,
  );
  const [installed, setInstalled] = useState(false);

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

  async function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (!installPrompt || installed) return;

    event.preventDefault();
    setInstallPrompt(null);
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } catch {
      router.push("/offline#install");
    }
  }

  return (
    <Link
      className={buttonStyles("secondary", "lg")}
      href="/offline#install"
      onClick={(event) => void handleClick(event)}
    >
      <Download aria-hidden="true" className="size-4" />
      <span>{installed ? "Offline setup" : "Install PDFForge"}</span>
    </Link>
  );
}
