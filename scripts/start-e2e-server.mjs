import { cpSync, existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const standalone = join(root, ".next", "standalone");
if (!existsSync(join(standalone, "server.js"))) {
  throw new Error("Run npm run build before the browser tests.");
}
cpSync(join(root, "public"), join(standalone, "public"), {
  recursive: true,
  force: true,
});
cpSync(join(root, ".next", "static"), join(standalone, ".next", "static"), {
  recursive: true,
  force: true,
});
process.env.PORT = process.argv[2] ?? "3100";
process.env.HOSTNAME = "127.0.0.1";
await import(pathToFileURL(join(standalone, "server.js")).href);
