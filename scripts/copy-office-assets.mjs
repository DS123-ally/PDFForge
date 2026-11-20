import { createReadStream, createWriteStream } from "node:fs";
import {
  copyFile,
  mkdir,
  readFile,
  rename,
  stat,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { createGzip } from "node:zlib";
import fontkit from "@pdf-lib/fontkit";
import {
  prepareOfficeAdapter,
  prepareOfficeLoader,
} from "../public/licenses/office/office-loader.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const config = JSON.parse(
  await readFile(join(root, "src/config/office-runtime.json"), "utf8"),
);
const pkg = join(root, "node_modules/@matbee/libreoffice-converter");
const { version } = JSON.parse(
  await readFile(join(pkg, "package.json"), "utf8"),
);
if (version !== config.version)
  throw new Error("The Office renderer and asset versions must match.");
const dest = join(
  root,
  "public/office-engine",
  version + "-" + config.revision,
);
await mkdir(dest, { recursive: true });
// Use the exact families in the renderer's filesystem. Browser font aliases
// and metrically compatible replacements are not the original typefaces.
const loader = await readFile(join(pkg, "wasm/soffice.js"), "utf8");
const data = await readFile(join(pkg, "wasm/soffice.data"));
const families = new Set();
function addFamilyNames(bytes) {
  const { records } = fontkit.create(bytes).name;
  for (const name of [
    ...Object.values(records.fontFamily ?? {}),
    ...Object.values(records.preferredFamily ?? {}),
  ]) {
    if (name.trim()) families.add(name);
  }
}
for (const entry of loader.matchAll(
  /\{filename:"[^"]+\.(?:ttf|otf)",start:(\d+),end:(\d+)\}/g,
)) {
  addFamilyNames(data.subarray(Number(entry[1]), Number(entry[2])));
}
if (!families.size) throw new Error("The Office font inventory is empty.");
addFamilyNames(
  await readFile(
    join(root, "public/form-fonts/NotoSansDevanagari-Regular.ttf"),
  ),
);
await writeFile(
  join(root, "src/config/office-font-families.json"),
  JSON.stringify([...families].sort(), null, 2) + "\n",
);
for (const name of config.assets) {
  const target = join(dest, name);
  if (name.endsWith(".gz")) {
    const source = join(pkg, "wasm", name.slice(0, -3));
    if ((await stat(source)).size < 1_000_000)
      throw new Error("Incomplete Office engine: " + name);
    await pipeline(
      createReadStream(source),
      createGzip({ level: 6 }),
      createWriteStream(target + ".tmp"),
    );
    await rename(target + ".tmp", target);
  } else if (name === "soffice.js") {
    await writeFile(target, prepareOfficeLoader(loader));
  } else if (name === "converter.js") {
    const source = await readFile(
      join(pkg, "dist/browser.worker.global.js"),
      "utf8",
    );
    await writeFile(target, prepareOfficeAdapter(source));
  } else {
    const source =
      name === "worker.js"
        ? join(root, "scripts/office-worker.js")
        : join(pkg, "wasm", name);
    await copyFile(source, target);
  }
}
const sizes = await Promise.all(
  config.assets.map((name) => stat(join(dest, name))),
);
console.log(
  `Local Office renderer: ${(sizes.reduce((n, s) => n + s.size, 0) / 1048576).toFixed(1)} MiB, loaded on demand.`,
);
