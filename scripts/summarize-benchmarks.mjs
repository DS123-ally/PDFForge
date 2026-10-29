import { readdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
const files = (await readdir("benchmark-results")).filter(
  (file) => file.endsWith(".json") && file !== "summary.json",
);
const results = await Promise.all(
  files.map(async (file) =>
    JSON.parse(await readFile(`benchmark-results/${file}`, "utf8")),
  ),
);
results.sort(
  (a, b) =>
    a.browser.localeCompare(b.browser) || a.scenario.localeCompare(b.scenario),
);
const host = {
  platform: os.platform(),
  release: os.release(),
  logicalCpus: os.cpus().length,
  ramGiB: Math.round(os.totalmem() / 1024 ** 3),
  node: process.version,
};
const summary = { schema: "pdfforge.benchmark-summary.v1", host, results };
await writeFile(
  "benchmark-results/summary.json",
  JSON.stringify(summary, null, 2) + "\n",
);
const ms = (value) =>
  value === undefined ? "—" : Math.round(value).toLocaleString("en-US");
const rows = results.map(
  (row) =>
    `| ${row.browser} | ${row.scenario} | ${row.pages ?? "—"} | ${ms(row.preflightMs)} | ${ms(row.processingMs ?? row.rejectionMs)} | ${ms(row.cancellationMs)} | ${ms(row.maxFrameGapMs)} | ${row.rendererHeapPeakBytes === null ? "unavailable" : (row.rendererHeapPeakBytes / 1024 ** 2).toFixed(1)} |`,
);
await writeFile(
  "benchmark-results/summary.md",
  `# Local synthetic benchmark\n\nHost: ${host.platform} ${host.release}; ${host.logicalCpus} logical CPUs; ${host.ramGiB} GiB RAM; Node ${host.node}.\n\n| Browser | Scenario | Pages | Preflight ms | Processing/rejection ms | Cancel ms | Max frame gap ms | Renderer heap MiB |\n|---|---|---:|---:|---:|---:|---:|---:|\n${rows.join("\n")}\n\nSingle cold-context run per scenario; no universal speed threshold. Renderer heap samples exclude worker heaps, canvases, native allocations, and other processes. Values are not total peak memory. Synthetic results do not establish limits for arbitrary documents.\n`,
);
process.stdout.write(
  `Wrote ${results.length} benchmark records to benchmark-results/summary.md\n`,
);
