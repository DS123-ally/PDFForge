const runtimeUrl = (name) => new URL(name, self.location.href).href;
const readAsset = self.fetch.bind(self);
const downloads = new AbortController();
let cancelled = false;
let downloaded = 0;
let lastUpdate = 0;

self.addEventListener("message", (event) => {
  if (event.data?.type !== "cancel") return;
  event.stopImmediatePropagation();
  cancelled = true;
  downloads.abort();
  void preparation.then(() => {
    self.postMessage({ type: "cancelled" });
    self.close();
  });
});

function reportFailure() {
  if (!cancelled) self.postMessage({ type: "asset-error" });
}
self.addEventListener("unhandledrejection", (event) => {
  event.preventDefault();
  reportFailure();
});

async function readBinary(filename, mime) {
  const response = await readAsset(runtimeUrl(filename), {
    signal: downloads.signal,
    credentials: "omit",
    redirect: "error",
  });
  if (!response.ok || !response.body)
    throw new Error("Office engine asset unavailable.");
  const counted = response.body.pipeThrough(
    new TransformStream({
      transform(chunk, controller) {
        downloaded += chunk.byteLength;
        const now = performance.now();
        if (now - lastUpdate >= 500) {
          lastUpdate = now;
          self.postMessage({ type: "asset-progress", bytes: downloaded });
        }
        controller.enqueue(chunk);
      },
    }),
  );
  return new Response(counted.pipeThrough(new DecompressionStream("gzip")), {
    headers: { "Content-Type": mime },
  });
}

async function prepare() {
  // Download and compile before starting any shared-memory threads. A user can
  // safely stop a slow download without creating a native Office instance.
  const abortRead = (error) => {
    downloads.abort();
    throw error;
  };
  const [wasm, filesystem] = await Promise.allSettled([
    readBinary("soffice.wasm.gz", "application/wasm")
      .then((response) => WebAssembly.compileStreaming(response))
      .catch(abortRead),
    readBinary("soffice.data.gz", "application/octet-stream")
      .then((response) => response.arrayBuffer())
      .catch(abortRead),
  ]);
  if (cancelled) return;
  if (wasm.status === "rejected" || filesystem.status === "rejected")
    throw new Error("Office engine assets could not be prepared.");
  let compiled = wasm.value;
  let data = filesystem.value;
  self.configureOfficeModule = (module) => {
    module.getPreloadedPackage = () => {
      const filesystem = data;
      data = null;
      return filesystem;
    };
    module.instantiateWasm = (imports, receiveInstance) => {
      const binary = compiled;
      compiled = null;
      return receiveInstance(new WebAssembly.Instance(binary, imports), binary);
    };
  };
  importScripts(runtimeUrl("converter.js"));
}

self.fetch = () =>
  Promise.reject(new Error("External Office resources are unavailable."));
for (const level of ["log", "info", "warn", "debug", "error"])
  self.console[level] = () => {};
const preparation = prepare().catch(reportFailure);
