const CACHE_VERSION = "pdfforge-shell-v8";
const PACKAGE_PREFIX = "pdfforge-offline-v1-";
const SHELL_PATHS = [
  "/",
  "/offline",
  "/tools",
  "/workspace",
  "/privacy",
  "/about",
];
const MARKER = "/__pdfforge_offline_package__";
const OCR_PATHS = new Set([
  "/ocr/worker.min.js",
  "/ocr/eng.traineddata.gz",
  "/ocr/tesseract-core-lstm.wasm.js",
  "/ocr/tesseract-core-lstm.wasm",
  "/ocr/tesseract-core-simd-lstm.wasm.js",
  "/ocr/tesseract-core-simd-lstm.wasm",
]);
let preparing = false;
const OFFICE_PATHS = new Set(
  [
    "worker.js",
    "converter.js",
    "soffice.js",
    "soffice.worker.js",
    "soffice.wasm.gz",
    "soffice.data.gz",
  ].map((name) => "/office-engine/2.7.2-1/" + name),
);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(SHELL_PATHS)),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith("pdfforge-shell-") && key !== CACHE_VERSION,
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }
  const port = event.ports?.[0];
  if (!port) return;
  const command = event.data?.type;
  if (
    !["OFFLINE_STATUS", "PREPARE_OFFLINE", "REMOVE_OFFLINE"].includes(command)
  )
    return;
  event.waitUntil(
    (async () => {
      try {
        if (command === "PREPARE_OFFLINE") {
          if (preparing) throw new Error("Preparation is already running.");
          preparing = true;
          try {
            await prepareOffline(
              Boolean(event.data.includeOcr),
              Boolean(event.data.includeOffice),
              (done, total) =>
                port.postMessage({ type: "progress", done, total }),
            );
          } finally {
            preparing = false;
          }
        } else if (command === "REMOVE_OFFLINE") {
          if (preparing)
            throw new Error("Wait for offline preparation to finish.");
          await removePackages();
        }
        port.postMessage({
          type: "result",
          status: await offlineStatus(Boolean(event.data.verify)),
        });
      } catch {
        port.postMessage({
          type: "error",
          message:
            "Offline assets could not be verified or saved. Check the connection and browser storage, then retry.",
        });
      } finally {
        port.close();
      }
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  // Never record raw URLs, query strings or request bodies.
  if (event.clientId) {
    const url = new URL(request.url);
    const label = diagnosticLabel(url);
    event.waitUntil(
      self.clients.get(event.clientId).then((client) =>
        client?.postMessage({
          type: "PRIVACY_REQUEST",
          label,
          sameOrigin: url.origin === self.location.origin,
          expected:
            label !== "Request details hidden" &&
            ["GET", "HEAD"].includes(request.method),
        }),
      ),
    );
  }
  if (!shouldHandleRequest(request)) return;
  event.respondWith(
    request.mode === "navigate" ? navigation(request) : cachedAsset(request),
  );
});

function isStaticPath(path) {
  if (path === "/paper-grain.png" || path === "/christmas/santa-heart.webp") return true;
  return (
    /^\/(?:form-fonts\/NotoSans(?:Devanagari)?-Regular\.ttf|pdf-standard-fonts\/[a-zA-Z0-9_-]+\.(?:ttf|pfb))$/.test(
      path,
    ) ||
    (path.startsWith("/_next/static/") &&
      !path.includes("..") &&
      !/\.(pdf|zip)$/i.test(path))
  );
}

function diagnosticLabel(url) {
  if (url.origin !== self.location.origin || url.search)
    return "Request details hidden";
  if (isStaticPath(url.pathname)) return "App script, style, font or worker";
  if (OCR_PATHS.has(url.pathname)) return "English OCR asset";
  if (OFFICE_PATHS.has(url.pathname)) return "Office layout asset";
  if (SHELL_PATHS.includes(url.pathname)) return "Public app page";
  if (
    [
      "/sw.js",
      "/offline-assets.json",
      "/manifest.webmanifest",
      "/pwa-install-capture.js",
      "/videos/pdfforge-intro.mp4",
      "/videos/pdfforge-intro.webp",
    ].includes(url.pathname) ||
    /^\/icons\/[a-z0-9-]+\.png$/.test(url.pathname)
  )
    return "App setup asset";
  return "Request details hidden";
}

function shouldHandleRequest(request) {
  if (request.method !== "GET") return false;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.search) return false;
  if (request.mode === "navigate") return SHELL_PATHS.includes(url.pathname);
  if (url.hash) return false;
  return (
    isStaticPath(url.pathname) ||
    OCR_PATHS.has(url.pathname) ||
    OFFICE_PATHS.has(url.pathname) ||
    /^\/icons\/[a-z0-9-]+\.png$/.test(url.pathname) ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/pwa-install-capture.js"
  );
}

function shouldCacheAsset(request, response) {
  if (
    !shouldHandleRequest(request) ||
    !response.ok ||
    response.redirected ||
    response.type === "opaque"
  )
    return false;
  const url = new URL(request.url);
  if (
    SHELL_PATHS.includes(url.pathname) ||
    OCR_PATHS.has(url.pathname) ||
    OFFICE_PATHS.has(url.pathname)
  )
    return false;
  const type = response.headers.get("content-type")?.toLowerCase() ?? "";
  return (
    ![
      "application/pdf",
      "application/zip",
      "application/octet-stream",
      "text/html",
    ].some((value) => type.includes(value)) &&
    !/no-store|private/i.test(response.headers.get("cache-control") ?? "")
  );
}

async function savedPackage() {
  const names = (await caches.keys()).filter((key) =>
    key.startsWith(PACKAGE_PREFIX),
  );
  for (const name of names.reverse()) {
    const cache = await caches.open(name);
    const response = await cache.match(MARKER);
    if (response) {
      try {
        return { cache, name, data: await response.json() };
      } catch {
        /* Ignore incomplete packages. */
      }
    }
  }
  return null;
}

async function navigation(request) {
  try {
    return await fetch(request);
  } catch {
    const saved = await savedPackage();
    const shellPath = new URL(request.url).pathname;
    return (
      (await saved?.cache.match(shellPath)) ??
      (await (await caches.open(CACHE_VERSION)).match(shellPath)) ??
      Response.error()
    );
  }
}

async function cachedAsset(request) {
  const saved = await savedPackage();
  const prepared = await saved?.cache.match(request);
  if (prepared) return prepared;
  const cache = await caches.open(CACHE_VERSION);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (shouldCacheAsset(request, response))
    await cache.put(request, response.clone());
  return response;
}

function validAsset(entry, group) {
  if (
    !entry ||
    typeof entry.url !== "string" ||
    !/^[a-f0-9]{64}$/.test(entry.sha256) ||
    !Number.isSafeInteger(entry.bytes) ||
    entry.bytes < 1 ||
    entry.bytes > 64 * 1024 * 1024
  )
    return false;
  const url = new URL(entry.url, self.location.origin);
  if (
    url.origin !== self.location.origin ||
    url.search ||
    url.hash ||
    url.pathname !== entry.url
  )
    return false;
  return group === "office"
    ? OFFICE_PATHS.has(entry.url)
    : group === "ocr"
      ? OCR_PATHS.has(entry.url)
      : isStaticPath(entry.url) ||
        [
          "/manifest.webmanifest",
          "/pwa-install-capture.js",
          "/icons/icon-32.png",
          "/icons/icon-48.png",
          "/icons/apple-touch-icon.png",
          "/icons/icon-192.png",
          "/icons/icon-512.png",
        ].includes(entry.url);
}

function validManifest(manifest) {
  if (
    manifest?.schema !== "forge.offline.v1" ||
    !/^[a-f0-9]{64}$/.test(manifest.revision) ||
    !Array.isArray(manifest.app) ||
    !Array.isArray(manifest.ocr) ||
    manifest.app.length < 1 ||
    manifest.app.length > 4096 ||
    manifest.ocr.length !== OCR_PATHS.size ||
    (manifest.office !== undefined &&
      (!Array.isArray(manifest.office) ||
        manifest.office.length !== OFFICE_PATHS.size))
  )
    return false;
  const entries = [
    ...manifest.app,
    ...manifest.ocr,
    ...(manifest.office ?? []),
  ];
  return (
    manifest.app.every((entry) => validAsset(entry, "app")) &&
    manifest.ocr.every((entry) => validAsset(entry, "ocr")) &&
    (manifest.office ?? []).every((entry) => validAsset(entry, "office")) &&
    new Set(entries.map((entry) => entry.url)).size === entries.length &&
    entries.reduce((sum, entry) => sum + entry.bytes, 0) < 1024 * 1024 * 1024
  );
}

async function matchesAsset(response, asset, verify) {
  if (!response?.ok || response.redirected || response.type === "opaque")
    return false;
  if (!verify) return true;
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== asset.bytes) return false;
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (value) => value.toString(16).padStart(2, "0"),
  ).join("");
  return hash === asset.sha256;
}

async function prepareOffline(includeOcr, includeOffice, onProgress) {
  const response = await fetch("/offline-assets.json", {
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
  });
  if (!response.ok) throw new Error("Manifest unavailable.");
  const manifest = await response.json();
  if (!validManifest(manifest) || (includeOffice && !manifest.office))
    throw new Error("Manifest invalid.");
  const previous = await savedPackage();
  await removePackages(previous?.name);
  const name =
    PACKAGE_PREFIX +
    manifest.revision +
    (includeOcr ? "-ocr-" : "-app-") +
    crypto.randomUUID();
  const cache = await caches.open(name);
  const assets = [
    ...manifest.app,
    ...(includeOcr ? manifest.ocr : []),
    ...(includeOffice ? manifest.office : []),
  ];
  let done = 0;
  const total = assets.length + SHELL_PATHS.length;
  try {
    for (const asset of assets) {
      const existing = await previous?.cache.match(asset.url);
      if (await matchesAsset(existing?.clone(), asset, true)) {
        await cache.put(asset.url, existing);
      } else {
        const fetched = await fetch(asset.url, {
          cache: "reload",
          credentials: "omit",
          redirect: "error",
        });
        if (!(await matchesAsset(fetched.clone(), asset, true)))
          throw new Error("Asset integrity check failed.");
        await cache.put(asset.url, fetched);
      }
      onProgress(++done, total);
    }
    for (const path of SHELL_PATHS) {
      const page = await fetch(path, {
        cache: "reload",
        credentials: "omit",
        redirect: "error",
        headers: { Accept: "text/html" },
      });
      if (!page.ok || !page.headers.get("content-type")?.includes("text/html"))
        throw new Error("Shell unavailable.");
      await cache.put(path, page);
      onProgress(++done, total);
    }
    await cache.put(
      MARKER,
      new Response(
        JSON.stringify({
          manifest,
          includeOcr,
          includeOffice,
          preparedAt: new Date().toISOString(),
        }),
        { headers: { "content-type": "application/json" } },
      ),
    );
    await removePackages(name);
  } catch (error) {
    await caches.delete(name);
    throw error;
  }
}

async function removePackages(keep) {
  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => name.startsWith(PACKAGE_PREFIX) && name !== keep)
      .map((name) => caches.delete(name)),
  );
}

async function offlineStatus(verify = false) {
  const saved = await savedPackage();
  const empty = {
    appReady: false,
    ocrReady: false,
    officeReady: false,
    missing: 0,
    preparedAt: null,
    revision: null,
    bytes: 0,
    updateAvailable: false,
  };
  if (!saved || !validManifest(saved.data.manifest)) return empty;
  const { manifest, includeOcr, includeOffice, preparedAt } = saved.data;
  let updateAvailable = false;
  if (verify) {
    try {
      const latest = await fetch("/offline-assets.json", {
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
      });
      const current = await latest.json();
      if (validManifest(current))
        updateAvailable = current.revision !== manifest.revision;
    } catch {
      /* An offline check can still verify the saved version. */
    }
  }
  let appMissing = 0;
  let ocrMissing = 0;
  let officeMissing = 0;
  for (const path of SHELL_PATHS) {
    const response = await saved.cache.match(path);
    if (
      !response?.ok ||
      !response.headers.get("content-type")?.includes("text/html")
    )
      appMissing++;
  }
  for (const asset of manifest.app) {
    if (
      !(await matchesAsset(await saved.cache.match(asset.url), asset, verify))
    )
      appMissing++;
  }
  if (includeOcr) {
    for (const asset of manifest.ocr) {
      if (
        !(await matchesAsset(await saved.cache.match(asset.url), asset, verify))
      )
        ocrMissing++;
    }
  }
  if (includeOffice) {
    for (const asset of manifest.office ?? []) {
      if (
        !(await matchesAsset(await saved.cache.match(asset.url), asset, verify))
      )
        officeMissing++;
    }
  }
  return {
    appReady: appMissing === 0 && !updateAvailable,
    officeReady: Boolean(
      includeOffice &&
      manifest.office &&
      appMissing === 0 &&
      officeMissing === 0 &&
      !updateAvailable,
    ),
    ocrReady:
      includeOcr && appMissing === 0 && ocrMissing === 0 && !updateAvailable,
    updateAvailable,
    missing: appMissing + ocrMissing + officeMissing,
    preparedAt,
    revision: manifest.revision.slice(0, 12),
    bytes: [
      ...manifest.app,
      ...(includeOcr ? manifest.ocr : []),
      ...(includeOffice ? (manifest.office ?? []) : []),
    ].reduce((sum, asset) => sum + asset.bytes, 0),
  };
}
