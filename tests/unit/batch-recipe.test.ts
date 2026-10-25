import JSZip from "jszip";
import { describe, expect, it } from "vitest";

import {
  createBatchRecipeArchive,
  validateBatchRecipe,
  type BatchRecipeItem,
} from "@/lib/recipes/batch-recipe";
import { createRecipeStep } from "@/lib/recipes/recipe";

describe("batch recipes", () => {
  it("requires independent steps and rejects Merge PDFs", () => {
    expect(() =>
      validateBatchRecipe([createRecipeStep("add-page-numbers")]),
    ).not.toThrow();
    expect(() => validateBatchRecipe([createRecipeStep("merge-pdf")])).toThrow(
      "Remove Merge PDFs",
    );
  });

  it("archives only successful outputs and uses unique names", async () => {
    const bytes = new Uint8Array([1, 2, 3]).buffer;
    const items: BatchRecipeItem[] = [
      {
        fileId: "one",
        name: "one.pdf",
        status: "success",
        progress: 100,
        result: {
          fileCount: 1,
          filename: "copy-recipe.pdf",
          outputBytes: bytes,
          totalBytes: 3,
          totalPages: 1,
        },
      },
      {
        fileId: "two",
        name: "two.pdf",
        status: "success",
        progress: 100,
        result: {
          fileCount: 1,
          filename: "copy-recipe.pdf",
          outputBytes: bytes,
          totalBytes: 3,
          totalPages: 1,
        },
      },
      {
        fileId: "bad",
        name: "bad.pdf",
        status: "error",
        progress: 0,
        message: "Processing failed",
      },
    ];

    const zip = await JSZip.loadAsync(await createBatchRecipeArchive(items));
    expect(Object.keys(zip.files)).toEqual([
      "copy-recipe.pdf",
      "copy-recipe-2.pdf",
    ]);
    expect(await zip.file("copy-recipe.pdf")?.async("uint8array")).toEqual(
      new Uint8Array([1, 2, 3]),
    );
  });
});
