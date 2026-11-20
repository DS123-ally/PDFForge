export type OfflineStatus = {
  appReady: boolean;
  ocrReady: boolean;
  officeReady: boolean;
  missing: number;
  preparedAt: string | null;
  revision: string | null;
  bytes: number;
  updateAvailable: boolean;
};

export async function offlineCommand(
  type: "OFFLINE_STATUS" | "PREPARE_OFFLINE" | "REMOVE_OFFLINE",
  options: {
    includeOcr?: boolean;
    includeOffice?: boolean;
    verify?: boolean;
    onProgress?: (done: number, total: number) => void;
  } = {},
): Promise<OfflineStatus> {
  if (!window.isSecureContext || !("serviceWorker" in navigator)) {
    throw new Error(
      "Offline setup needs HTTPS or localhost and service worker support.",
    );
  }
  const registration = await new Promise<ServiceWorkerRegistration>(
    (resolve, reject) => {
      const timer = window.setTimeout(
        () =>
          reject(
            new Error(
              "Offline setup is unavailable. Use a production build and allow service workers.",
            ),
          ),
        15_000,
      );
      void navigator.serviceWorker.ready.then((ready) => {
        window.clearTimeout(timer);
        resolve(ready);
      }, reject);
    },
  );
  const worker = registration.active;
  if (registration.waiting)
    throw new Error(
      "Reload the app to activate the new offline worker, then retry.",
    );
  if (!worker)
    throw new Error("The offline worker is not active yet. Retry shortly.");

  return new Promise<OfflineStatus>((resolve, reject) => {
    const channel = new MessageChannel();
    let timer: number;
    const close = () => {
      window.clearTimeout(timer);
      channel.port1.close();
    };
    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(
        () => {
          close();
          reject(
            new Error(
              "Offline setup timed out. Check the connection and storage, then retry.",
            ),
          );
        },
        type === "PREPARE_OFFLINE" ? 120_000 : 30_000,
      );
    };
    channel.port1.onmessage = ({ data }) => {
      resetTimer();
      if (data?.type === "progress") {
        options.onProgress?.(data.done, data.total);
      } else if (data?.type === "result") {
        close();
        resolve(data.status as OfflineStatus);
      } else if (data?.type === "error") {
        close();
        reject(
          new Error(
            "Offline assets could not be verified or saved. Check the connection and browser storage, then retry.",
          ),
        );
      }
    };
    resetTimer();
    worker.postMessage(
      {
        type,
        includeOcr: options.includeOcr,
        includeOffice: options.includeOffice,
        verify: options.verify,
      },
      [channel.port2],
    );
  });
}
