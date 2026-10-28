/** Release only PDFForge's public app cache when a production origin runs dev. */
export async function clearDevelopmentAppCache({
  serviceWorker,
  cacheStorage,
  origin,
}: {
  serviceWorker?: ServiceWorkerContainer;
  cacheStorage?: CacheStorage;
  origin: string;
}) {
  if (!serviceWorker) return false;
  const ownScript = new URL("/sw.js", origin).href;
  const owns = (worker: ServiceWorker | null) =>
    worker?.scriptURL === ownScript;
  const registrations = await serviceWorker.getRegistrations();
  await Promise.all(
    registrations
      .filter((registration) =>
        [
          registration.active,
          registration.waiting,
          registration.installing,
        ].some(owns),
      )
      .map((registration) => registration.unregister()),
  );
  // Storage can be denied while unregistering still works. In that case release
  // the controller without making diagnostics a requirement for rendering.
  try {
    if (cacheStorage) {
      const names = await cacheStorage.keys();
      await Promise.all(
        names
          .filter(
            (name) =>
              name.startsWith("pdfforge-shell-") ||
              name.startsWith("pdfforge-offline-v1-"),
          )
          .map((name) => cacheStorage.delete(name)),
      );
    }
  } catch {
    // No document storage is read or changed here.
  }
  return owns(serviceWorker.controller);
}
