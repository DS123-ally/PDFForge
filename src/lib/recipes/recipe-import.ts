import type { TextPosition } from "@/lib/pdf/edit-pdf";
import type { PrivacySanitizeOptions } from "@/lib/pdf/privacy-sanitize";
import { validateRecipeStructure, type RecipeStep } from "@/lib/recipes/recipe";
import type { ExportedRecipe } from "@/lib/recipes/recipe-export";

export const maxRecipeImportBytes = 256 * 1024;
const maxRecipeSteps = 100;
const positions: readonly TextPosition[] = [
  "center",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];
const sanitizeFields: readonly (keyof PrivacySanitizeOptions)[] = [
  "dropAttachments",
  "dropJavascript",
  "flattenForms",
  "stripFormValues",
  "stripImageExif",
  "stripMetadata",
];

export function parseRecipeImport(json: string): ExportedRecipe {
  if (new TextEncoder().encode(json).byteLength > maxRecipeImportBytes) {
    throw new Error("Recipe JSON must be 256 KiB or smaller.");
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error("This file is not valid JSON.");
  }

  const recipe = record(parsed, "Recipe");
  fields(recipe, ["schema", "exportedAt", "id", "name", "steps"], "Recipe");

  if (recipe.schema !== "forge.private-recipe.v1") {
    throw new Error("Unsupported recipe version. Import a PDFForge v1 export.");
  }

  const exportedAt = string(recipe.exportedAt, "Export date", 40);
  const exportDate = new Date(exportedAt);
  if (
    !Number.isFinite(exportDate.getTime()) ||
    exportDate.toISOString() !== exportedAt
  ) {
    throw new Error("The recipe export date is invalid.");
  }

  const id = nonemptyString(recipe.id, "Recipe ID", 128);
  const name = nonemptyString(recipe.name, "Recipe name", 200).trim();

  if (!Array.isArray(recipe.steps) || recipe.steps.length === 0) {
    throw new Error("The recipe must contain at least one step.");
  }
  if (recipe.steps.length > maxRecipeSteps) {
    throw new Error("A recipe can contain at most 100 steps.");
  }

  const steps = recipe.steps.map((step, index) => parseStep(step, index + 1));
  if (new Set(steps.map((step) => step.id)).size !== steps.length) {
    throw new Error("Recipe step IDs must be unique.");
  }
  validateRecipeStructure(steps, 1);

  return {
    exportedAt,
    id,
    name,
    schema: "forge.private-recipe.v1",
    steps,
  };
}

function parseStep(value: unknown, number: number): RecipeStep {
  const label = `Step ${number}`;
  const step = record(value, label);
  const id = nonemptyString(step.id, `${label} ID`, 128);

  switch (step.type) {
    case "merge-pdf":
    case "remove-metadata":
    case "flatten-pdf":
      fields(step, ["id", "type"], label);
      return { id, type: step.type };
    case "rotate-pdf": {
      fields(step, ["id", "type", "degrees", "ranges"], label);
      const degrees = oneOf(step.degrees, [90, 180, 270], `${label} degrees`);
      const ranges = string(step.ranges, `${label} pages`, 1000);
      checkPageRanges(ranges, label);
      return { degrees, id, ranges, type: step.type };
    }
    case "add-watermark":
      fields(
        step,
        ["id", "type", "opacity", "position", "rotation", "text"],
        label,
      );
      return {
        id,
        opacity: numberInRange(step.opacity, `${label} opacity`, 0.05, 1),
        position: oneOf(step.position, positions, `${label} position`),
        rotation: numberInRange(step.rotation, `${label} rotation`, -360, 360),
        text: string(step.text, `${label} text`, 1000),
        type: step.type,
      };
    case "add-page-numbers":
      fields(step, ["id", "type", "format", "position", "startNumber"], label);
      return {
        format: oneOf(
          step.format,
          ["page", "page-of-total"] as const,
          `${label} format`,
        ),
        id,
        position: oneOf(step.position, positions, `${label} position`),
        startNumber: numberInRange(
          step.startNumber,
          `${label} starting number`,
          1,
          1_000_000,
          true,
        ),
        type: step.type,
      };
    case "add-headers-footers":
      fields(step, ["id", "type", "headerText", "footerText"], label);
      return {
        footerText: string(step.footerText, `${label} footer`, 1000),
        headerText: string(step.headerText, `${label} header`, 1000),
        id,
        type: step.type,
      };
    case "scan-redact-pii":
      fields(
        step,
        ["id", "type", "confirmAllMatches", "includeHiddenTextPages"],
        label,
      );
      return {
        confirmAllMatches: boolean(
          step.confirmAllMatches,
          `${label} confirmation`,
        ),
        id,
        includeHiddenTextPages: boolean(
          step.includeHiddenTextPages,
          `${label} hidden-text option`,
        ),
        type: step.type,
      };
    case "sanitize-pdf": {
      fields(step, ["id", "type", "sanitize"], label);
      const options = record(step.sanitize, `${label} sanitization`);
      fields(options, sanitizeFields, `${label} sanitization`);
      const sanitize = Object.fromEntries(
        sanitizeFields.map((key) => [
          key,
          boolean(options[key], `${label} ${key}`),
        ]),
      ) as PrivacySanitizeOptions;
      return { id, sanitize, type: step.type };
    }
    case "password-protect-pdf":
      fields(step, ["id", "type"], label);
      return { id, type: step.type };
    default:
      throw new Error(`${label} has an unsupported type.`);
  }
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`);
  }
  return value as Record<string, unknown>;
}

function fields(
  value: Record<string, unknown>,
  expected: readonly string[],
  label: string,
) {
  if (
    expected.some((key) => !Object.hasOwn(value, key)) ||
    Object.keys(value).some((key) => !expected.includes(key))
  ) {
    throw new Error(`${label} contains missing or unsupported fields.`);
  }
}

function string(value: unknown, label: string, maxLength: number): string {
  if (typeof value !== "string" || value.length > maxLength) {
    throw new Error(
      `${label} must be text of at most ${maxLength} characters.`,
    );
  }
  return value;
}

function nonemptyString(value: unknown, label: string, maxLength: number) {
  const result = string(value, label, maxLength);
  if (!result.trim()) {
    throw new Error(`${label} cannot be empty.`);
  }
  return result;
}

function boolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`${label} must be true or false.`);
  }
  return value;
}

function numberInRange(
  value: unknown,
  label: string,
  minimum: number,
  maximum: number,
  integer = false,
): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < minimum ||
    value > maximum ||
    (integer && !Number.isInteger(value))
  ) {
    throw new Error(`${label} is outside the supported range.`);
  }
  return value;
}

function oneOf<T extends string | number>(
  value: unknown,
  options: readonly T[],
  label: string,
): T {
  if (!options.includes(value as T)) {
    throw new Error(`${label} is unsupported.`);
  }
  return value as T;
}

function checkPageRanges(value: string, label: string) {
  if (!value.trim()) return;

  for (const part of value.split(",")) {
    const match = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(part);
    const start = Number(match?.[1]);
    const end = Number(match?.[2] ?? match?.[1]);
    if (
      !match ||
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < 1 ||
      end < start
    ) {
      throw new Error(`${label} has invalid page ranges.`);
    }
  }
}
