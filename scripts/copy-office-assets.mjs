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
    const source = await readFile(join(pkg, "wasm", name), "utf8");
    await writeFile(target, prepareOfficeLoader(source));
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
