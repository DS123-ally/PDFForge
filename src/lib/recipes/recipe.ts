import type { PdfEditOptions, TextPosition } from "@/lib/pdf/edit-pdf";
import { PageRangeError, parsePageIntervals } from "@/lib/pdf/page-ranges";
import { minPasswordLength } from "@/lib/pdf/password-pdf";
import {
  defaultPrivacySanitizeOptions,
  type PrivacySanitizeOptions,
} from "@/lib/pdf/privacy-sanitize";

export const pipelineStepTypes = [
  "merge-pdf",
  "rotate-pdf",
  "add-watermark",
  "add-page-numbers",
  "add-headers-footers",
  "remove-metadata",
  "scan-redact-pii",
  "flatten-pdf",
  "sanitize-pdf",
  "password-protect-pdf",
] as const;

export type PipelineStepType = (typeof pipelineStepTypes)[number];

export type RecipeStep =
  | { id: string; type: "merge-pdf" }
  | {
      degrees: number;
      id: string;
      ranges: string;
      type: "rotate-pdf";
    }
  | {
      id: string;
      opacity: number;
      position: TextPosition;
      rotation: number;
      text: string;
      type: "add-watermark";
    }
  | {
      format: "page" | "page-of-total";
      id: string;
      position: TextPosition;
      startNumber: number;
      type: "add-page-numbers";
    }
  | {
      footerText: string;
      headerText: string;
      id: string;
      type: "add-headers-footers";
    }
  | { id: string; type: "remove-metadata" }
  | { id: string; type: "flatten-pdf" }
  | {
      id: string;
      sanitize: PrivacySanitizeOptions;
      type: "sanitize-pdf";
    }
  | {
      confirmAllMatches: boolean;
      id: string;
      includeHiddenTextPages: boolean;
      type: "scan-redact-pii";
    }
  | {
      id: string;
      password?: string;
      type: "password-protect-pdf";
    };

export type StoredRecipe = {
  id: string;
  name: string;
  steps: RecipeStep[];
  updatedAt: string;
};

export const pipelineStepLabels: Record<PipelineStepType, string> = {
  "add-headers-footers": "Add headers and footers",
  "add-page-numbers": "Add page numbers",
  "add-watermark": "Add watermark",
  "flatten-pdf": "Flatten form fields",
  "merge-pdf": "Merge PDFs",
  "password-protect-pdf": "Password protect",
  "remove-metadata": "Strip metadata",
  "rotate-pdf": "Rotate pages",
  "scan-redact-pii": "Scan and redact PII",
  "sanitize-pdf": "Sanitize (privacy)",
};

export function createRecipeStep(type: PipelineStepType): RecipeStep {
  const id = createStepId();

  switch (type) {
    case "merge-pdf":
      return { id, type };
    case "rotate-pdf":
      return { degrees: 90, id, ranges: "", type };
    case "add-watermark":
      return {
        id,
        opacity: 0.25,
        position: "center",
        rotation: -35,
        text: "Confidential",
        type,
      };
    case "add-page-numbers":
      return {
        format: "page-of-total",
        id,
        position: "bottom-right",
        startNumber: 1,
        type,
      };
    case "add-headers-footers":
      return { footerText: "", headerText: "", id, type };
    case "remove-metadata":
      return { id, type };
    case "flatten-pdf":
      return { id, type };
    case "sanitize-pdf":
      return { id, sanitize: { ...defaultPrivacySanitizeOptions }, type };
    case "scan-redact-pii":
      return {
        confirmAllMatches: true,
        id,
        includeHiddenTextPages: true,
        type,
      };
    case "password-protect-pdf":
      return { id, password: "", type };
  }
}

export function createCleanCopyPresetSteps(): RecipeStep[] {
  return [
    createRecipeStep("remove-metadata"),
    createRecipeStep("sanitize-pdf"),
  ];
}

export function createRedactCopyPresetSteps(): RecipeStep[] {
  return [createRecipeStep("scan-redact-pii"), createRecipeStep("flatten-pdf")];
}

export function createNumberPacketPresetSteps(): RecipeStep[] {
  return [createRecipeStep("merge-pdf"), createRecipeStep("add-page-numbers")];
}

export type RecipePreset = {
  createSteps: () => RecipeStep[];
  id: string;
  name: string;
  summary: string;
};

export const recipePresets: readonly RecipePreset[] = [
  {
    createSteps: createSendExternallyPresetSteps,
    id: "send-externally",
    name: "Send externally",
    summary:
      "Strip metadata, redact confirmed PII, flatten, watermark, and password-protect a copy you can send. Add a password before you run it.",
  },
  {
    createSteps: createCleanCopyPresetSteps,
    id: "clean-a-copy",
    name: "Clean a copy",
    summary:
      "Strip document properties, attachments, scripts, form values, and image EXIF.",
  },
  {
    createSteps: createRedactCopyPresetSteps,
    id: "redact-a-copy",
    name: "Redact a copy",
    summary:
      "Find emails, phones, and IDs, redact the confirmed hits, then flatten the pages.",
  },
  {
    createSteps: createNumberPacketPresetSteps,
    id: "number-a-packet",
    name: "Number a packet",
    summary: "Merge the PDFs you drop, then add page numbers.",
  },
];

export function getRecipePreset(id: string) {
  return recipePresets.find((preset) => preset.id === id);
}

export function getRecipePresetHref(id: string) {
  return `/tools/private-recipes#${id}`;
}

export function createSendExternallyPresetSteps(): RecipeStep[] {
  const watermark = createRecipeStep("add-watermark") as Extract<
    RecipeStep,
    { type: "add-watermark" }
  >;

  return [
    createRecipeStep("remove-metadata"),
    createRecipeStep("scan-redact-pii"),
    createRecipeStep("flatten-pdf"),
    {
      ...watermark,
      opacity: 0.18,
      position: "center",
      rotation: -35,
      text: "External copy",
    },
    createRecipeStep("password-protect-pdf"),
  ];
}

type RecipeCheck = "single" | "batch" | "structure";

type RecipeIssue = {
  message: string;
  stepIndex?: number;
  field?: "password" | "ranges";
};

export function getRecipeIssues(
  steps: readonly RecipeStep[],
  fileCount: number,
  check: RecipeCheck = "single",
): RecipeIssue[] {
  if (!steps.length) return [{ message: "Add at least one step." }];

  const issues: RecipeIssue[] = [];
  const firstMerge = steps.findIndex((step) => step.type === "merge-pdf");
  if (check !== "batch" && fileCount > 1 && firstMerge === -1) {
    issues.push({
      stepIndex: 0,
      message: "Add Merge PDFs as the first step to combine these PDFs.",
    });
  }

  steps.forEach((step, stepIndex) => {
    if (step.type === "merge-pdf") {
      if (check === "batch") {
        issues.push({
          stepIndex,
          message:
            "Remove Merge PDFs to run this recipe on each file separately.",
        });
      } else if (stepIndex !== firstMerge) {
        issues.push({
          stepIndex,
          message: "Remove this extra Merge PDFs step.",
        });
      } else if (stepIndex > 0) {
        issues.push({
          stepIndex,
          message: "Move Merge PDFs to the first step.",
        });
      }
    }
    if (step.type === "password-protect-pdf") {
      if (stepIndex !== steps.length - 1) {
        issues.push({
          stepIndex,
          message: "Use Password protect once, as the last step.",
        });
      }
      if (
        check !== "structure" &&
        (step.password?.length ?? 0) < minPasswordLength
      ) {
        issues.push({
          stepIndex,
          field: "password",
          message: `Use a password of at least ${minPasswordLength} characters.`,
        });
      }
    }
    if (
      check !== "structure" &&
      step.type === "rotate-pdf" &&
      step.ranges.trim()
    ) {
      try {
        parsePageIntervals(step.ranges);
      } catch (error) {
        if (!(error instanceof PageRangeError)) throw error;
        issues.push({ stepIndex, field: "ranges", message: error.message });
      }
    }
  });
  return issues;
}

export function validateRecipe(
  steps: readonly RecipeStep[],
  fileCount: number,
  check: RecipeCheck = "single",
) {
  const [issue] = getRecipeIssues(steps, fileCount, check);
  if (issue) throw new Error(issue.message);
}

export function validateRecipeStructure(
  steps: readonly RecipeStep[],
  fileCount: number,
) {
  validateRecipe(steps, fileCount, "structure");
}

export function recipeHasPasswordStep(steps: readonly RecipeStep[]) {
  return steps.some((step) => step.type === "password-protect-pdf");
}

export function stripRecipeSecrets(steps: readonly RecipeStep[]): RecipeStep[] {
  return steps.map((step) => {
    if (step.type === "password-protect-pdf") {
      return { id: step.id, type: step.type };
    }

    return structuredClone(step);
  });
}

export function toEditOptions(step: RecipeStep): PdfEditOptions | null {
  switch (step.type) {
    case "rotate-pdf":
      return {
        degrees: step.degrees,
        selection: step.ranges.trim()
          ? { mode: "custom", ranges: step.ranges }
          : { mode: "all" },
        type: "rotate",
      };
    case "add-watermark":
      return {
        opacity: step.opacity,
        position: step.position,
        rotation: step.rotation,
        text: step.text,
        type: "watermark",
      };
    case "add-page-numbers":
      return {
        format: step.format,
        position: step.position,
        startNumber: step.startNumber,
        type: "page-numbers",
      };
    case "add-headers-footers":
      return {
        footerText: step.footerText,
        headerText: step.headerText,
        type: "header-footer",
      };
    case "remove-metadata":
      return { type: "remove-metadata" };
    default:
      return null;
  }
}

function createStepId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `step-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
