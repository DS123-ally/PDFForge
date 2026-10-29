import { assertOutputBudget } from "@/lib/performance/resource-limits";
import {
  pageCheckpoint,
  type PageWorkOptions,
} from "@/lib/performance/page-work";
import JSZip from "jszip";

import type { PdfWorkerResult } from "@/lib/workers/pdf-worker-types";
import { validateRecipe, type RecipeStep } from "@/lib/recipes/recipe";

export type BatchRecipeStatus =
  "queued" | "processing" | "success" | "error" | "cancelled";

export type BatchRecipeItem = {
  fileId: string;
  name: string;
  relativePath?: string;
  status: BatchRecipeStatus;
  progress: number;
  message?: string;
  result?: PdfWorkerResult;
};

export function validateBatchRecipe(steps: readonly RecipeStep[]) {
  validateRecipe(steps, 1);

  if (steps.some((step) => step.type === "merge-pdf")) {
    throw new Error(
      "Remove Merge PDFs to run this recipe on each file separately.",
    );
  }
}

export async function createBatchRecipeArchive(
  items: readonly BatchRecipeItem[],
  options: PageWorkOptions = {},
) {
  const zip = new JSZip();
  const usedNames = new Set<string>();

  let bytes = 0;
  for (const item of items) {
    await pageCheckpoint(options, 0, 0, "Building batch archive");
    if (item.status !== "success" || !item.result?.outputBytes) {
      continue;
    }

    bytes += item.result.outputBytes.byteLength;
    assertOutputBudget(bytes);
    const filename = uniqueArchiveName(
      item.result.filename ?? "document-recipe.pdf",
      usedNames,
    );
    zip.file(filename, item.result.outputBytes);

    if (item.result.outputCheckReport) {
      const reportName = uniqueArchiveName(
        `checks/${filename.replace(/\.pdf$/i, "")}.json`,
        usedNames,
      );
      zip.file(
        reportName,
        `${JSON.stringify(item.result.outputCheckReport, null, 2)}\n`,
      );
    }
  }

  const output = await zip.generateAsync(
    { type: "arraybuffer", compression: "STORE" },
    () => {
      if (options.signal?.aborted)
        throw new DOMException("Cancelled", "AbortError");
    },
  );
  assertOutputBudget(output.byteLength);
  return output;
}

function uniqueArchiveName(name: string, usedNames: Set<string>) {
  const normalized = name
    .replace(/\\/g, "/")
    .split("/")
    .filter(Boolean)
    .map((part) => (part === "." || part === ".." ? "document" : part))
    .join("/");
  const safe = normalized || "document.pdf";
  const dot = safe.lastIndexOf(".");
  const stem = dot > safe.lastIndexOf("/") ? safe.slice(0, dot) : safe;
  const extension = dot > safe.lastIndexOf("/") ? safe.slice(dot) : "";
  let candidate = safe;
  let index = 2;

  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${stem}-${index}${extension}`;
    index += 1;
  }

  usedNames.add(candidate.toLowerCase());
  return candidate;
}
