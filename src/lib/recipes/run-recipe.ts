import { createOutputName } from "@/lib/files/create-output-name";
import { hashBytes } from "@/lib/integrity/hash-file";
import { editPdfBuffer } from "@/lib/pdf/edit-pdf";
import { flattenPdfBuffer } from "@/lib/pdf/flatten-pdf";
import { mergePdfBuffers, PdfMergeCancelledError } from "@/lib/pdf/merge-pdf";
import { createOutputCheckReport } from "@/lib/pdf/output-check-report";
import { protectPdfBuffer } from "@/lib/pdf/password-pdf";
import { destroyLoadingTask, getPdfJs } from "@/lib/pdf/pdfjs";
import {
  sanitizePdfBuffer,
  type PrivacySanitizeOptions,
} from "@/lib/pdf/privacy-sanitize";
import { scanPrivacyRisk } from "@/lib/pdf/privacy-risk";
import { percentRectToPdfRegion, redactPdfBuffer } from "@/lib/pdf/redact-pdf";
import { verifyTokensRemovedFromTextLayer } from "@/lib/pdf/redaction-check";
import {
  pipelineStepLabels,
  toEditOptions,
  validateRecipe,
  type RecipeStep,
} from "@/lib/recipes/recipe";
import type { RecipeIntegrityTrail } from "@/lib/recipes/recipe-integrity";

export type RecipeFile = {
  bytes: ArrayBuffer;
  name: string;
};

type RecipeWorkingFile = {
  bytes: ArrayBuffer;
  confirmedTokens: string[];
  name: string;
  pages: number;
  uninspectedImagePages: number;
};

export async function runRecipe(
  files: readonly RecipeFile[],
  steps: readonly RecipeStep[],
  options: {
    isCancelled?: () => boolean;
    onProgress?: (progress: number, message: string) => void;
  } = {},
) {
  validateRecipe(steps, files.length);

  if (files.length === 0) {
    throw new Error("Add at least one PDF.");
  }

  let current: RecipeWorkingFile[] = files.map((file) => ({
    bytes: file.bytes,
    confirmedTokens: [],
    name: file.name,
    pages: 0,
    uninspectedImagePages: 0,
  }));
  const sourceName = files[0]?.name ?? "document.pdf";
  const beforeHashes = await Promise.all(
    files.map(async (file) => ({
      hash: await hashBytes(file.bytes, "SHA-256"),
      name: file.name,
    })),
  );

  for (const [index, step] of steps.entries()) {
    throwIfCancelled(options.isCancelled);
    const label = pipelineStepLabels[step.type];
    const start = Math.round((index / steps.length) * 90);
    options.onProgress?.(start, `Running ${label}`);

    current = [await runStep(current, step, sourceName, options.isCancelled)];
  }

  const output = current[0];

  if (!output) {
    throw new Error("The recipe produced no PDF.");
  }

  options.onProgress?.(92, "Checking the output locally");
  const filename = createOutputName(sourceName, { suffix: "recipe" });
  const integrityTrail: RecipeIntegrityTrail = {
    after: {
      hash: await hashBytes(output.bytes, "SHA-256"),
      name: filename,
    },
    algorithm: "SHA-256",
    before: beforeHashes,
  };
  const passwordProtected = steps.at(-1)?.type === "password-protect-pdf";
  const redactionCheck =
    !passwordProtected && output.confirmedTokens.length > 0
      ? await verifyTokensRemovedFromTextLayer(
          output.bytes,
          output.confirmedTokens,
        ).catch(() => undefined)
      : undefined;
  const outputCheckReport = await createOutputCheckReport(output.bytes, {
    expectedPageCount: output.pages,
    operations: steps.map((step) => step.type),
    onRenderPage: (checked, total) => {
      throwIfCancelled(options.isCancelled);
      options.onProgress?.(
        92 + Math.round((checked / total) * 7),
        `Checking rendered output page ${checked} of ${total}`,
      );
    },
    passwordProtected,
    sanitize: requestedSanitization(steps),
    textCheck: redactionCheck,
    textTokens: output.confirmedTokens,
    uninspectedImagePages: output.uninspectedImagePages,
  });
  throwIfCancelled(options.isCancelled);
  options.onProgress?.(100, "Recipe output is ready");

  return {
    fileCount: files.length,
    filename,
    integrityTrail,
    outputCheckReport,
    outputBytes: output.bytes,
    redactionCheck,
    totalPages: output.pages,
  };
}

async function runStep(
  files: RecipeWorkingFile[],
  step: RecipeStep,
  sourceName: string,
  isCancelled?: () => boolean,
) {
  if (step.type === "merge-pdf") {
    const merged = await mergePdfBuffers(
      files.map((file) => file.bytes),
      { isCancelled },
    );
    return {
      bytes: merged.outputBytes,
      confirmedTokens: [],
      name: sourceName,
      pages: merged.totalPages,
      uninspectedImagePages: 0,
    };
  }

  const input = files[0];

  if (!input) {
    throw new Error("A PDF is required for this step.");
  }

  const edit = toEditOptions(step);

  if (edit) {
    const edited = await editPdfBuffer(input.bytes, edit, sourceName);
    return {
      bytes: edited.outputBytes,
      confirmedTokens: input.confirmedTokens,
      name: sourceName,
      pages: edited.totalPages,
      uninspectedImagePages: input.uninspectedImagePages,
    };
  }

  if (step.type === "flatten-pdf") {
    const flattened = await flattenPdfBuffer(input.bytes, sourceName);
    return {
      bytes: flattened.outputBytes,
      confirmedTokens: input.confirmedTokens,
      name: sourceName,
      pages: flattened.totalPages,
      uninspectedImagePages: input.uninspectedImagePages,
    };
  }

  if (step.type === "sanitize-pdf") {
    const sanitized = await sanitizePdfBuffer(
      input.bytes,
      step.sanitize,
      sourceName,
    );
    return {
      bytes: sanitized.outputBytes,
      confirmedTokens: input.confirmedTokens,
      name: sourceName,
      pages: sanitized.totalPages,
      uninspectedImagePages: input.uninspectedImagePages,
    };
  }

  if (step.type === "scan-redact-pii") {
    return scanAndRedactPii(input, step, sourceName);
  }

  if (step.type === "password-protect-pdf") {
    const protectedPdf = await protectPdfBuffer(
      input.bytes,
      step.password ?? "",
      sourceName,
    );
    return {
      bytes: protectedPdf.outputBytes,
      confirmedTokens: input.confirmedTokens,
      name: sourceName,
      pages: protectedPdf.totalPages,
      uninspectedImagePages: input.uninspectedImagePages,
    };
  }

  throw new Error("This step cannot run in a recipe.");
}

async function scanAndRedactPii(
  input: RecipeWorkingFile,
  step: Extract<RecipeStep, { type: "scan-redact-pii" }>,
  sourceName: string,
) {
  const bytes = input.bytes;
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(bytes.slice(0)),
    disableAutoFetch: true,
    disableStream: true,
    useWorkerFetch: false,
  });

  try {
    const document = await loadingTask.promise;
    const report = await scanPrivacyRisk(bytes, document);
    const regions = [];
    const confirmedTokens = step.confirmAllMatches
      ? [...input.confirmedTokens, ...report.matches.map((match) => match.text)]
      : input.confirmedTokens;
    const uninspectedImagePages = Math.max(
      input.uninspectedImagePages,
      report.textlessPages.length,
    );

    if (step.confirmAllMatches) {
      for (const match of report.matches) {
        const page = await document.getPage(match.box.pageNumber);
        const viewport = page.getViewport({ scale: 1 });
        regions.push(
          percentRectToPdfRegion(
            { height: viewport.height, width: viewport.width },
            match.box.pageNumber,
            match.box,
          ),
        );
        page.cleanup();
      }
    }

    const rasterizePages = step.includeHiddenTextPages
      ? report.hiddenTextPages
      : [];

    if (regions.length === 0 && rasterizePages.length === 0) {
      const totalPages = document.numPages;
      await document.cleanup();
      return {
        bytes,
        confirmedTokens,
        name: sourceName,
        pages: totalPages,
        uninspectedImagePages,
      };
    }

    const redacted = await redactPdfBuffer(bytes, {
      rasterizePages,
      regions,
      sourceName,
    });
    await document.cleanup();

    return {
      bytes: redacted.outputBytes,
      confirmedTokens,
      name: sourceName,
      pages: redacted.totalPages,
      uninspectedImagePages,
    };
  } finally {
    destroyLoadingTask(loadingTask);
  }
}

function throwIfCancelled(isCancelled?: () => boolean) {
  if (isCancelled?.()) {
    throw new PdfMergeCancelledError();
  }
}

function requestedSanitization(steps: readonly RecipeStep[]) {
  const requested: Partial<PrivacySanitizeOptions> = {};

  for (const step of steps) {
    if (step.type === "remove-metadata") {
      requested.stripMetadata = true;
    }

    if (step.type === "sanitize-pdf") {
      for (const key of Object.keys(step.sanitize) as Array<
        keyof PrivacySanitizeOptions
      >) {
        requested[key] = Boolean(requested[key] || step.sanitize[key]);
      }
    }
  }

  return requested;
}
