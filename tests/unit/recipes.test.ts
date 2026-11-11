import { PDFDocument, PDFName } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { hashBytes } from "@/lib/integrity/hash-file";
import { outputNeedsReview } from "@/lib/pdf/output-check-report";
import {
  createCleanCopyPresetSteps,
  createNumberPacketPresetSteps,
  createRecipeStep,
  createRedactCopyPresetSteps,
  createSendExternallyPresetSteps,
  getRecipeIssues,
  pipelineStepLabels,
  recipePresets,
  stripRecipeSecrets,
  validateRecipe,
} from "@/lib/recipes/recipe";
import {
  createRecipeExport,
  recipeExportFilename,
  recipeExportToJson,
} from "@/lib/recipes/recipe-export";
import { parseRecipeImport } from "@/lib/recipes/recipe-import";
import {
  recipeStorageKey,
  recipeStoreContainsSecrets,
  readRecipeStore,
  saveRecipe,
  setRecipeStorageOptIn,
} from "@/lib/recipes/recipe-storage";
import { runRecipe } from "@/lib/recipes/run-recipe";
import { createPdfBytes, toArrayBuffer } from "../fixtures/pdf";

class MemoryStorage implements Storage {
  private data = new Map<string, string>();

  get length() {
    return this.data.size;
  }

  clear() {
    this.data.clear();
  }

  getItem(key: string) {
    return this.data.get(key) ?? null;
  }

  key(index: number) {
    return [...this.data.keys()][index] ?? null;
  }

  removeItem(key: string) {
    this.data.delete(key);
  }

  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
}

describe("validateRecipe", () => {
  it("identifies each blocking step and keeps entered passwords out of the issues", () => {
    const steps = [
      { id: "p", type: "password-protect-pdf" as const, password: "secret" },
      createRecipeStep("merge-pdf"),
      { id: "r", type: "rotate-pdf" as const, degrees: 90, ranges: "1-x" },
    ];
    const issues = getRecipeIssues(steps, 2);
    expect(issues).toMatchObject([
      { stepIndex: 0, message: expect.stringMatching(/last step/) },
      { stepIndex: 0, field: "password" },
      { stepIndex: 1, message: expect.stringMatching(/first step/) },
      { stepIndex: 2, field: "ranges" },
    ]);
    expect(JSON.stringify(issues)).not.toContain("secret");
    expect(getRecipeIssues(steps, 2, "batch")[2]).toMatchObject({
      stepIndex: 1,
      message: expect.stringMatching(/Remove Merge PDFs/),
    });
  });

  it("requires merge first for multiple files and protect last", () => {
    expect(() =>
      validateRecipe([createRecipeStep("add-page-numbers")], 2),
    ).toThrow(/merge/i);
    expect(() =>
      validateRecipe(
        [
          createRecipeStep("merge-pdf"),
          {
            id: "p",
            password: "long-enough-secret",
            type: "password-protect-pdf",
          },
          createRecipeStep("remove-metadata"),
        ],
        2,
      ),
    ).toThrow(/last step/i);
  });

  it("builds the send externally preset in the expected order", () => {
    const steps = createSendExternallyPresetSteps();

    expect(steps.map((step) => step.type)).toEqual([
      "remove-metadata",
      "scan-redact-pii",
      "flatten-pdf",
      "add-watermark",
      "password-protect-pdf",
    ]);
    expect(pipelineStepLabels["scan-redact-pii"]).toBe("Scan and redact PII");
    expect(steps[1]).toMatchObject({
      confirmAllMatches: true,
      includeHiddenTextPages: true,
    });
    expect(steps[3]).toMatchObject({
      text: "External copy",
      type: "add-watermark",
    });
  });

  it("offers clean, redact, and packet presets after send externally", () => {
    expect(recipePresets.map((preset) => preset.id)).toEqual([
      "send-externally",
      "clean-a-copy",
      "redact-a-copy",
      "number-a-packet",
    ]);
    expect(createCleanCopyPresetSteps().map((step) => step.type)).toEqual([
      "remove-metadata",
      "sanitize-pdf",
    ]);
    expect(createRedactCopyPresetSteps().map((step) => step.type)).toEqual([
      "scan-redact-pii",
      "flatten-pdf",
    ]);
    expect(createNumberPacketPresetSteps().map((step) => step.type)).toEqual([
      "merge-pdf",
      "add-page-numbers",
    ]);
  });
});

describe("runRecipe", () => {
  it("merges then numbers pages locally", async () => {
    const first = toArrayBuffer(await createPdfBytes({ pageCount: 1 }));
    const second = toArrayBuffer(await createPdfBytes({ pageCount: 2 }));
    const result = await runRecipe(
      [
        { bytes: first, name: "first.pdf" },
        { bytes: second, name: "second.pdf" },
      ],
      [createRecipeStep("merge-pdf"), createRecipeStep("add-page-numbers")],
    );
    const output = await PDFDocument.load(result.outputBytes);

    expect(result.fileCount).toBe(2);
    expect(result.totalPages).toBe(3);
    expect(result.filename).toBe("first-recipe.pdf");
    expect(output.getPageCount()).toBe(3);
    expect(result.integrityTrail).toMatchObject({
      after: { name: "first-recipe.pdf" },
      algorithm: "SHA-256",
      before: [
        { hash: await hashBytes(first, "SHA-256"), name: "first.pdf" },
        { hash: await hashBytes(second, "SHA-256"), name: "second.pdf" },
      ],
    });
    expect(result.integrityTrail?.after.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(result.outputCheckReport.output.sha256).toBe(
      result.integrityTrail?.after.hash,
    );
    expect(result.outputCheckReport.checks).toContainEqual(
      expect.objectContaining({ id: "page-count", status: "passed" }),
    );
    expect(outputNeedsReview(result.outputCheckReport)).toBe(false);
  });

  it("removes XMP before adding page numbers and passes the metadata check", async () => {
    const source = await PDFDocument.create();
    source.addPage([320, 420]);
    source.setTitle("Private title");
    source.setAuthor("Private author");
    source.catalog.set(
      PDFName.of("Metadata"),
      source.context.register(
        source.context.stream("<x:xmpmeta>Private XMP</x:xmpmeta>", {}),
      ),
    );

    const result = await runRecipe(
      [{ bytes: toArrayBuffer(await source.save()), name: "sample.pdf" }],
      [
        createRecipeStep("remove-metadata"),
        createRecipeStep("add-page-numbers"),
      ],
    );
    const output = await PDFDocument.load(result.outputBytes);

    expect(output.catalog.lookup(PDFName.of("Metadata"))).toBeUndefined();
    expect(new TextDecoder("latin1").decode(result.outputBytes)).not.toContain(
      "Private XMP",
    );
    expect(result.outputCheckReport.checks).toContainEqual(
      expect.objectContaining({ id: "metadata", status: "passed" }),
    );
  });
});

describe("recipe storage", () => {
  it("does not write until opt-in and never stores passwords or PDF bytes", () => {
    const storage = new MemoryStorage();
    const steps = [
      createRecipeStep("merge-pdf"),
      {
        id: "protect",
        password: "super-secret-pass",
        type: "password-protect-pdf" as const,
      },
    ];

    expect(() =>
      saveRecipe({ id: "r1", name: "Packet", steps }, storage),
    ).toThrow(/turn on/i);

    setRecipeStorageOptIn(true, storage);
    saveRecipe({ id: "r1", name: "Packet", steps }, storage);

    const raw = storage.getItem(recipeStorageKey) ?? "";
    const store = readRecipeStore(storage);

    expect(recipeStorageKey).not.toMatch(
      /pdf|document|file|password|metadata/i,
    );
    expect(recipeStoreContainsSecrets(raw)).toBe(false);
    expect(raw).not.toContain("super-secret-pass");
    expect(raw).not.toContain("%PDF");
    expect(stripRecipeSecrets(steps)[1]).toEqual({
      id: "protect",
      type: "password-protect-pdf",
    });
    expect(store.recipes[0]?.steps[1]).not.toHaveProperty("password");
  });
});

describe("recipe JSON export", () => {
  it("exports non-secret recipe settings as stable JSON", () => {
    const exported = createRecipeExport({
      exportedAt: "2026-10-10T00:00:00.000Z",
      id: "send",
      name: "Send externally",
      steps: [
        createRecipeStep("remove-metadata"),
        {
          id: "protect",
          password: "super-secret-pass",
          type: "password-protect-pdf",
        },
      ],
    });
    const json = recipeExportToJson(exported);

    expect(exported.steps[1]).toEqual({
      id: "protect",
      type: "password-protect-pdf",
    });
    expect(json).toContain('"schema": "forge.private-recipe.v1"');
    expect(json).not.toContain("super-secret-pass");
    expect(recipeExportFilename(exported.name)).toBe(
      "send-externally-recipe.json",
    );
  });
});

describe("recipe JSON import", () => {
  const validJson = () =>
    recipeExportToJson(
      createRecipeExport({
        exportedAt: "2026-10-10T00:00:00.000Z",
        id: "imported-recipe",
        name: "Client packet",
        steps: [
          createRecipeStep("merge-pdf"),
          createRecipeStep("sanitize-pdf"),
          {
            id: "protect",
            password: "secret-password",
            type: "password-protect-pdf",
          },
        ],
      }),
    );

  it("round-trips an export without restoring a password", () => {
    const imported = parseRecipeImport(validJson());

    expect(imported.name).toBe("Client packet");
    expect(imported.steps.map((step) => step.type)).toEqual([
      "merge-pdf",
      "sanitize-pdf",
      "password-protect-pdf",
    ]);
    expect(imported.steps[2]).toEqual({
      id: "protect",
      type: "password-protect-pdf",
    });
    expect(JSON.stringify(imported)).not.toContain("secret-password");
    expect(() => validateRecipe(imported.steps, 2)).toThrow(/password/i);
  });

  it("rejects malformed, unsupported, and oversized files", () => {
    expect(() => parseRecipeImport("{")).toThrow(/valid JSON/i);
    expect(() => parseRecipeImport("x".repeat(256 * 1024 + 1))).toThrow(
      /256 KiB/i,
    );
    expect(() =>
      parseRecipeImport(validJson().replace("forge.private-recipe.v1", "v2")),
    ).toThrow(/unsupported recipe version/i);
  });

  it("rejects unknown fields, unsupported steps, and embedded passwords", () => {
    const base = JSON.parse(validJson());
    expect(() =>
      parseRecipeImport(
        JSON.stringify({ ...base, steps: [{ id: "x", type: "run-script" }] }),
      ),
    ).toThrow(/unsupported type/i);
    expect(() =>
      parseRecipeImport(
        JSON.stringify({
          ...base,
          steps: [{ id: "x", type: "remove-metadata", uploadUrl: "/api" }],
        }),
      ),
    ).toThrow(/unsupported fields/i);
    expect(() =>
      parseRecipeImport(
        JSON.stringify({
          ...base,
          steps: [
            {
              id: "x",
              password: "should-not-import",
              type: "password-protect-pdf",
            },
          ],
        }),
      ),
    ).toThrow(/unsupported fields/i);
  });

  it("checks step options and order before preview", () => {
    const base = JSON.parse(validJson());
    expect(() =>
      parseRecipeImport(
        JSON.stringify({
          ...base,
          steps: [{ degrees: 45, id: "x", ranges: "1", type: "rotate-pdf" }],
        }),
      ),
    ).toThrow(/degrees/i);
    expect(() =>
      parseRecipeImport(
        JSON.stringify({
          ...base,
          steps: [
            { id: "x", type: "password-protect-pdf" },
            { id: "y", type: "remove-metadata" },
          ],
        }),
      ),
    ).toThrow(/last step/i);
  });
});
