import office from "@/config/office-runtime.json";

export type CacheDecisionInput = {
  cacheControl?: string | null;
  contentType?: string | null;
  destination?: string;
  method: string;
  url: string;
  offlineOcr?: boolean;
  offlineOffice?: boolean;
};

const officePaths = new Set(
  office.assets.map(
    (asset) => `/office-engine/${office.version}-${office.revision}/${asset}`,
  ),
);

const ocrPaths = new Set([
  "/ocr/worker.min.js",
  "/ocr/eng.traineddata.gz",
  "/ocr/tesseract-core-lstm.wasm",
  "/ocr/tesseract-core-lstm.wasm.js",
  "/ocr/tesseract-core-simd-lstm.wasm",
  "/ocr/tesseract-core-simd-lstm.wasm.js",
]);

const shellPaths = new Set([
  "/",
  "/offline",
  "/tools",
  "/workspace",
  "/privacy",
  "/about",
  "/manifest.webmanifest",
]);

export function isSensitiveDocumentRequest({
  contentType,
  method,
  url,
}: CacheDecisionInput) {
  if (method !== "GET" && method !== "HEAD") {
    return true;
  }

  const parsed = safeUrl(url);

  if (!parsed) {
    return true;
  }

  if (parsed.protocol === "blob:" || parsed.protocol === "data:") {
    return true;
  }

  const path = parsed.pathname.toLowerCase();
  const type = contentType?.toLowerCase() ?? "";

  return (
    path.endsWith(".pdf") ||
    path.endsWith(".zip") ||
    type.includes("application/pdf") ||
    type.includes("application/zip") ||
    type.includes("application/octet-stream")
  );
}

export function shouldCacheResponse(input: CacheDecisionInput) {
  const parsed = safeUrl(input.url);
  if (
    !parsed ||
    input.method !== "GET" ||
    parsed.search ||
    parsed.hash ||
    /no-store|private/i.test(input.cacheControl ?? "")
  )
    return false;
  if (
    (input.offlineOcr && ocrPaths.has(parsed.pathname)) ||
    (input.offlineOffice && officePaths.has(parsed.pathname))
  ) {
    return !/application\/(pdf|zip)/i.test(input.contentType ?? "");
  }
  if (isSensitiveDocumentRequest(input)) {
    return false;
  }

  if (parsed.searchParams.has("token") || parsed.searchParams.has("password")) {
    return false;
  }

  if (parsed.pathname.includes("webpack-hmr") || parsed.pathname === "/sw.js") {
    return false;
  }

  if (parsed.pathname.startsWith("/ocr/")) {
    return false;
  }

  if (shellPaths.has(parsed.pathname)) {
    return true;
  }

  return (
    parsed.pathname.startsWith("/_next/static/") ||
    parsed.pathname.startsWith("/icons/") ||
    parsed.pathname === "/paper-grain.png" ||
    parsed.pathname === "/christmas/santa-heart.webp" ||
    parsed.pathname === "/manifest.webmanifest"
  );
}

export function isAppShellPath(pathname: string) {
  return shellPaths.has(pathname);
}

function safeUrl(url: string) {
  try {
    return new URL(url, "http://127.0.0.1");
  } catch {
    return null;
  }
}
