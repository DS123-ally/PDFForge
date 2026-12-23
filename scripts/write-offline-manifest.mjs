import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import loaderUtils from "next/dist/compiled/loader-utils3/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const staticRoot = join(root, ".next", "static");
const publicRoot = join(root, "public");
const officeConfig = JSON.parse(
  await readFile(join(root, "src/config/office-runtime.json"), "utf8"),
);
const office = await Promise.all(
  officeConfig.assets.map((name) => {
    const url = `/office-engine/${officeConfig.version}-${officeConfig.revision}/${name}`;
    return asset(join(publicRoot, url.slice(1)), url);
  }),
);

async function filesIn(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  return (
    await Promise.all(
      entries.map((entry) => {
        const path = join(directory, entry.name);
        return entry.isDirectory() ? filesIn(path) : [path];
      }),
    )
  ).flat();
}

async function asset(path, url) {
  const bytes = await readFile(path);
  return {
    url,
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}

const app = await Promise.all(
  (await filesIn(staticRoot))
    .filter((path) => !path.endsWith(".map"))
    .sort()
    .map((path) =>
      asset(
        path,
        `/_next/static/${relative(staticRoot, path).split(sep).join("/")}`,
      ),
    ),
);
for (const url of [
  "/manifest.webmanifest",
  "/pwa-install-capture.js",
  "/paper-grain.png",
  "/christmas/santa-heart.webp",
  "/icons/icon-32.png",
  "/icons/icon-48.png",
  "/icons/apple-touch-icon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
]) {
  app.push(await asset(join(publicRoot, url.slice(1)), url));
}
const ocr = await Promise.all(
  (await filesIn(join(publicRoot, "ocr")))
    .filter((path) => /\.(js|wasm|gz)$/.test(path))
    .sort()
    .map((path) =>
      asset(
        path,
        `/ocr/${relative(join(publicRoot, "ocr"), path).split(sep).join("/")}`,
      ),
    ),
);
for (const directory of ["form-fonts", "pdf-standard-fonts"]) {
  for (const path of (await filesIn(join(publicRoot, directory))).sort()) {
    if (/\.(ttf|otf|pfb)$/.test(path))
      app.push(
        await asset(
          path,
          "/" + relative(publicRoot, path).split(sep).join("/"),
        ),
      );
  }
}
if (
  ocr.length !== 6 ||
  !ocr.some(({ url }) => url === "/ocr/eng.traineddata.gz")
) {
  throw new Error(
    "Run npm run ocr:assets before building the offline package.",
  );
}
const revision = createHash("sha256")
  .update(await readFile(join(root, ".next", "BUILD_ID")))
  .update(JSON.stringify({ app, ocr, office }))
  .digest("hex");
await writeFile(
  join(publicRoot, "offline-assets.json"),
  JSON.stringify({
    schema: "forge.offline.v1",
    revision,
    app,
    ocr,
    office,
    // Match Next's metadata image loader exactly, rather than permitting
    // arbitrary cache-busting query strings in the browser privacy audit.
    frameworkRequests: [
      `/favicon.ico?${loaderUtils.getHashDigest(await readFile(join(root, "src", "app", "favicon.ico")))}`,
    ],
  }),
);
console.log(
  `Offline manifest: ${app.length} app assets, ${ocr.length} English OCR assets and ${office.length} Office layout assets.`,
);
