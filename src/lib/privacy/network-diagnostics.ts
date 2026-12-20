export type RequestObservation = {
  id: number;
  label: string;
  source: "Page timing" | "Service worker";
  sameOrigin: boolean;
  expected: boolean;
};

const labels = new Set([
  "App script, style, font or worker",
  "English OCR asset",
  "Office layout asset",
  "Public app page",
  "App setup asset",
  "Request details hidden",
]);
const empty = {
  supported: false,
  total: 0,
  unexpected: 0,
  observations: [] as RequestObservation[],
};
let snapshot = empty;
const listeners = new Set<() => void>();

export function classifyObservedUrl(value: string, origin: string) {
  try {
    const url = new URL(value, origin);
    if (["blob:", "data:"].includes(url.protocol)) return null;
    const sameOrigin = url.origin === origin;
    let label = "Request details hidden";
    if (sameOrigin && !url.search && !url.hash) {
      if (
        url.pathname.startsWith("/_next/static/") ||
        /^\/(?:form-fonts\/NotoSans(?:Devanagari)?-Regular\.ttf|pdf-standard-fonts\/[a-zA-Z0-9_-]+\.(?:ttf|pfb))$/.test(
          url.pathname,
        )
      )
        label = "App script, style, font or worker";
      else if (
        /^\/office-engine\/2\.7\.2-1\/(?:worker\.js|converter\.js|soffice\.(?:js|worker\.js|wasm\.gz|data\.gz))$/.test(
          url.pathname,
        )
      )
        label = "Office layout asset";
      else if (
        /^\/ocr\/(worker\.min\.js|eng\.traineddata\.gz|tesseract-core-(simd-)?lstm\.wasm(\.js)?)$/.test(
          url.pathname,
        )
      )
        label = "English OCR asset";
      else if (
        /^\/(|workspace|tools(?:\/[a-z-]+)?|privacy|offline|about|compare\/[a-z-]+|for\/[a-z-]+)$/.test(
          url.pathname,
        )
      )
        label = "Public app page";
      else if (
        [
          "/sw.js",
          "/offline-assets.json",
          "/manifest.webmanifest",
          "/favicon.ico",
          "/videos/pdfforge-intro.mp4",
          "/videos/pdfforge-intro.webp",
        ].includes(url.pathname) ||
        /^\/icons\/[a-z0-9-]+\.png$/.test(url.pathname)
      )
        label = "App setup asset";
    }
    return { label, sameOrigin, expected: label !== "Request details hidden" };
  } catch {
    return {
      label: "Request details hidden",
      sameOrigin: false,
      expected: false,
    };
  }
}

function append(observation: Omit<RequestObservation, "id">) {
  const item = { ...observation, id: snapshot.total + 1 };
  snapshot = {
    ...snapshot,
    total: item.id,
    unexpected: snapshot.unexpected + Number(!item.expected),
    observations: [...snapshot.observations.slice(-59), item],
  };
  listeners.forEach((listener) => listener());
}

export function startNetworkDiagnostics() {
  snapshot = { ...empty, supported: "PerformanceObserver" in window };
  const record = (entry: PerformanceEntry) => {
    const classified = classifyObservedUrl(entry.name, window.location.origin);
    if (classified) append({ ...classified, source: "Page timing" });
  };
  window.performance.getEntriesByType?.("navigation").forEach(record);
  let observer: PerformanceObserver | undefined;
  if ("PerformanceObserver" in window) {
    try {
      observer = new PerformanceObserver((list) =>
        list.getEntries().forEach(record),
      );
      observer.observe({ type: "resource", buffered: true });
    } catch {
      snapshot = { ...snapshot, supported: false };
    }
  }
  const onMessage = ({ data }: MessageEvent) => {
    if (data?.type !== "PRIVACY_REQUEST" || !labels.has(data.label)) return;
    append({
      label: data.label,
      sameOrigin: data.sameOrigin === true,
      expected: data.expected === true,
      source: "Service worker",
    });
  };
  let serviceWorker: ServiceWorkerContainer | undefined;
  try {
    serviceWorker = navigator.serviceWorker;
    serviceWorker?.addEventListener("message", onMessage);
  } catch {
    // Restricted browser profiles can deny service-worker access. Diagnostics
    // must remain optional and must never prevent the document UI from loading.
  }
  listeners.forEach((listener) => listener());
  return () => {
    observer?.disconnect();
    serviceWorker?.removeEventListener("message", onMessage);
    snapshot = empty;
  };
}

export const subscribeNetworkDiagnostics = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const getNetworkDiagnostics = () => snapshot;
export const getServerNetworkDiagnostics = () => empty;
