"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type InstallWindow = Window & {
  __pdfForgeInstallPrompt?: InstallPromptEvent | null;
};

type InstallResult = "accepted" | "dismissed" | "unavailable" | "error";

type PwaInstallContextValue = {
  canInstall: boolean;
  installed: boolean;
  useChromeForInstall: boolean;
  install: () => Promise<InstallResult>;
};

const PwaInstallContext = createContext<PwaInstallContextValue>({
  canInstall: false,
  installed: false,
  useChromeForInstall: false,
  install: async () => "unavailable",
});

export function PwaInstallProvider({ children }: { children: ReactNode }) {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(
    null,
  );
  const [installed, setInstalled] = useState(false);
  const [useChromeForInstall, setUseChromeForInstall] = useState(false);

  useEffect(() => {
    let active = true;
    const installWindow = window as InstallWindow;
    const samsungInternet = /SamsungBrowser\//i.test(navigator.userAgent);
    queueMicrotask(() => {
      if (active) setUseChromeForInstall(samsungInternet);
    });
    if (samsungInternet) installWindow.__pdfForgeInstallPrompt = null;
    const standalone = window.matchMedia?.("(display-mode: standalone)");
    const appleStandalone = navigator as Navigator & { standalone?: boolean };
    const updateInstalled = () =>
      setInstalled(Boolean(standalone?.matches || appleStandalone.standalone));
    const onInstallPrompt = (event: Event) => {
      event.preventDefault();
      if (samsungInternet) return;
      installWindow.__pdfForgeInstallPrompt = event as InstallPromptEvent;
      setInstallPrompt(installWindow.__pdfForgeInstallPrompt);
    };
    const onInstalled = () => {
      installWindow.__pdfForgeInstallPrompt = null;
      setInstalled(true);
      setInstallPrompt(null);
    };

    updateInstalled();
    standalone?.addEventListener("change", updateInstalled);
    window.addEventListener("beforeinstallprompt", onInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    queueMicrotask(() => {
      if (active)
        setInstallPrompt(
          samsungInternet
            ? null
            : (installWindow.__pdfForgeInstallPrompt ?? null),
        );
    });
    return () => {
      active = false;
      standalone?.removeEventListener("change", updateInstalled);
      window.removeEventListener("beforeinstallprompt", onInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = useCallback(async (): Promise<InstallResult> => {
    if (useChromeForInstall || !installPrompt) return "unavailable";
    (window as InstallWindow).__pdfForgeInstallPrompt = null;
    setInstallPrompt(null);
    try {
      await installPrompt.prompt();
      return (await installPrompt.userChoice).outcome;
    } catch {
      return "error";
    }
  }, [installPrompt, useChromeForInstall]);

  const value = useMemo(
    () => ({
      canInstall: installPrompt !== null && !useChromeForInstall,
      installed,
      useChromeForInstall,
      install,
    }),
    [installPrompt, installed, useChromeForInstall, install],
  );

  return (
    <PwaInstallContext.Provider value={value}>
      {children}
    </PwaInstallContext.Provider>
  );
}

export function usePwaInstall() {
  return useContext(PwaInstallContext);
}
