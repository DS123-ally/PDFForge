import { cpSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dest = join(root, "public", "pdf-standard-fonts");
mkdirSync(dest, { recursive: true });
cpSync(join(root, "node_modules", "pdfjs-dist", "standard_fonts"), dest, {
  recursive: true,
});
console.log("Copied local PDF form font assets.");
