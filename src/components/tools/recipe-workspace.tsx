"use client";

import {
  type ChangeEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { PdfViewer } from "@/components/pdf/pdf-viewer";
import { PrivacyNotice } from "@/components/pdf/privacy-notice";
import { DownloadResultCard } from "@/components/tools/download-result-card";
import { BatchRecipeWorkspace } from "@/components/tools/batch-recipe-workspace";
import { MobileActionBar } from "@/components/tools/mobile-action-bar";
import { OutputCheckReportPanel } from "@/components/tools/output-check-report-panel";
import { ProcessingCard } from "@/components/tools/processing-card";
import { RedactionCheckNotice } from "@/components/tools/redaction-check-notice";
import { RecipeIntegrityTrailNotice } from "@/components/tools/recipe-integrity-trail";
import { RecipeStepFields } from "@/components/tools/recipe-step-fields";
import { WorkspaceOptions } from "@/components/tools/workspace-panels";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { usePdfWorkerProcessor } from "@/hooks/use-pdf-worker-processor";
import { createDownload } from "@/lib/files/create-download";
import { outputNeedsReview } from "@/lib/pdf/output-check-report";
import {
  createRecipeStep,
  getRecipePreset,
  pipelineStepLabels,
  pipelineStepTypes,
  recipePresets,
  validateRecipe,
  type PipelineStepType,
  type RecipePreset,
  type RecipeStep,
} from "@/lib/recipes/recipe";
import {
  createRecipeExport,
  recipeExportFilename,
  recipeExportToJson,
  type ExportedRecipe,
} from "@/lib/recipes/recipe-export";
import {
  maxRecipeImportBytes,
  parseRecipeImport,
} from "@/lib/recipes/recipe-import";
import {
  deleteRecipe,
  getRecipeStoreServerSnapshot,
  getRecipeStoreSnapshot,
  saveRecipe,
  setRecipeStorageOptIn,
  subscribeRecipeStore,
  type StoredRecipe,
} from "@/lib/recipes/recipe-storage";

const fieldClass =
  "mt-2 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm outline-none focus:border-red-600 focus:ring-2 focus:ring-red-100";

export function RecipeWorkspace() {
  const [files, setFiles] = useState<LocalUploadedFile[]>([]);
  const [mode, setMode] = useState<"single" | "batch">("single");
  const [clearSignal, setClearSignal] = useState(0);
  const [steps, setSteps] = useState<RecipeStep[]>([]);
  const [addType, setAddType] = useState<PipelineStepType>("merge-pdf");
  const [recipeName, setRecipeName] = useState("Office packet");
  const [recipeId, setRecipeId] = useState(() => createLocalId());
  const [localError, setLocalError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    filename: string;
    recipe: ExportedRecipe;
  } | null>(null);
  const [isReadingImport, setIsReadingImport] = useState(false);
  const importRequest = useRef(0);
  const recipeStore = useSyncExternalStore(
    subscribeRecipeStore,
    getRecipeStoreSnapshot,
    getRecipeStoreServerSnapshot,
  );
  const { optedIn, recipes: savedRecipes } = recipeStore;
  const { cancel, reset, retry, start, state } = usePdfWorkerProcessor();
  const isBusy = state.status === "processing";
  const canRun = files.length > 0 && steps.length > 0 && !isBusy;
  const previewFile = useMemo(
    () => files.find((file) => isPdfFile(file.file))?.file ?? null,
    [files],
  );

  const handleFilesChange = useCallback(
    (nextFiles: LocalUploadedFile[]) => {
      setFiles(nextFiles);
      setLocalError(null);
      reset();
    },
    [reset],
  );

  function addStep() {
    setSteps((current) => [...current, createRecipeStep(addType)]);
    setLocalError(null);
  }

  const applyPreset = useCallback(
    (preset: RecipePreset) => {
      importRequest.current += 1;
      setIsReadingImport(false);
      setRecipeId(createLocalId());
      setRecipeName(preset.name);
      setSteps(preset.createSteps());
      setPendingImport(null);
      setLocalError(null);
      reset();

      if (
        window.location.pathname.startsWith("/tools/") &&
        window.location.hash !== `#${preset.id}`
      ) {
        window.history.replaceState(null, "", `#${preset.id}`);
      }
    },
    [reset],
  );

  useEffect(() => {
    function applyFromLocation() {
      const preset = getRecipePreset(window.location.hash.replace(/^#/, ""));

      if (preset) {
        applyPreset(preset);
      }
    }

    applyFromLocation();
    window.addEventListener("hashchange", applyFromLocation);
    return () => window.removeEventListener("hashchange", applyFromLocation);
  }, [applyPreset]);

  function moveStep(index: number, direction: -1 | 1) {
    setSteps((current) => {
      const nextIndex = index + direction;

      if (nextIndex < 0 || nextIndex >= current.length) {
        return current;
      }

      const next = [...current];
      const [removed] = next.splice(index, 1);
      next.splice(nextIndex, 0, removed);
      return next;
    });
  }

  function runPipeline() {
    setLocalError(null);

    try {
      validateRecipe(steps, files.length);
    } catch (error) {
      setLocalError(
        error instanceof Error ? error.message : "This recipe cannot run.",
      );
      return;
    }

    void start(files, "recipe", { recipe: { steps } });
  }

  function persistRecipe() {
    setLocalError(null);

    try {
      const stored = saveRecipe({
        id: recipeId,
        name: recipeName,
        steps,
      });
      setRecipeId(stored.id);
    } catch (error) {
      setLocalError(
        error instanceof Error
          ? error.message
          : "Recipe settings were not saved.",
      );
    }
  }

  function exportRecipeJson() {
    setLocalError(null);

    if (steps.length === 0) {
      setLocalError("Add at least one step before exporting a recipe.");
      return;
    }

    const exported = createRecipeExport({
      id: recipeId,
      name: recipeName.trim() || "Untitled recipe",
      steps,
    });
    const blob = new Blob([recipeExportToJson(exported)], {
      type: "application/json",
    });

    createDownload(blob, {
      filename: recipeExportFilename(exported.name),
    });
  }

  function loadRecipe(recipe: StoredRecipe) {
    importRequest.current += 1;
    setIsReadingImport(false);
    setRecipeId(recipe.id);
    setRecipeName(recipe.name);
    setSteps(structuredClone(recipe.steps));
    setPendingImport(null);
    setLocalError(null);
    reset();
  }

  async function selectRecipeJson(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    const request = ++importRequest.current;
    setPendingImport(null);
    setLocalError(null);

    if (!file) return;
    if (file.size > maxRecipeImportBytes) {
      setIsReadingImport(false);
      setLocalError("Recipe JSON must be 256 KiB or smaller.");
      return;
    }

    setIsReadingImport(true);
    try {
      const recipe = parseRecipeImport(await file.text());
      if (request === importRequest.current) {
        setPendingImport({ filename: file.name, recipe });
      }
    } catch (error) {
      if (request === importRequest.current) {
        setLocalError(
          error instanceof Error
            ? error.message
            : "The recipe could not be read.",
        );
      }
    } finally {
      if (request === importRequest.current) setIsReadingImport(false);
    }
  }

  function applyImportedRecipe() {
    if (!pendingImport) return;

    setRecipeId(createLocalId());
    setRecipeName(pendingImport.recipe.name);
    setSteps(
      pendingImport.recipe.steps.map((step) => ({
        ...structuredClone(step),
        id: createLocalId(),
      })),
    );
    setPendingImport(null);
    setLocalError(null);
    reset();
  }

  function processAnother() {
    setFiles([]);
    setClearSignal((value) => value + 1);
    setLocalError(null);
    reset();
  }

  return (
    <div className="pb-24 md:pb-0">
      <section className="mb-5 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold">How should this workflow run?</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            aria-pressed={mode === "single"}
            onClick={() => {
              setMode("single");
              reset();
            }}
            type="button"
            variant={mode === "single" ? "primary" : "secondary"}
          >
            One output / merge
          </Button>
          <Button
            aria-pressed={mode === "batch"}
            onClick={() => {
              setMode("batch");
              reset();
            }}
            type="button"
            variant={mode === "batch" ? "primary" : "secondary"}
          >
            Batch / separate outputs
          </Button>
        </div>
      </section>
      <FileUploader
        acceptedTypes={["pdf"]}
        allowDirectorySelection={mode === "batch"}
        allowReorder={mode === "single"}
        clearSignal={clearSignal}
        multiple
        onFilesChange={handleFilesChange}
      />

      <WorkspaceOptions>
        <section className="mt-6 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">Workflow steps</h2>
          <p className="mt-2 text-sm leading-6 text-zinc-600">
            {mode === "batch"
              ? "Choose one recipe to apply to every PDF separately. Merge PDFs cannot be used in a batch."
              : "Choose your files, then add the PDF steps you want to run. Some tools are available in their own workspaces."}
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {recipePresets.map((preset) => (
              <div
                className="rounded-xl border border-red-100 bg-red-50 p-4"
                key={preset.id}
              >
                <h3 className="font-bold text-red-950">{preset.name}</h3>
                <p className="mt-2 text-sm leading-6 text-red-900">
                  {preset.summary}
                </p>
                <Button
                  className="mt-3"
                  onClick={() => applyPreset(preset)}
                  type="button"
                  variant="secondary"
                >
                  Use {preset.name}
                </Button>
              </div>
            ))}
          </div>
          {mode === "single" && files.length > 1 ? (
            <p className="mt-3 text-sm leading-6 text-zinc-700">
              Start with Merge PDFs when more than one file is selected.
            </p>
          ) : null}

          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <label className="block min-w-0 flex-1 text-sm font-bold">
              Step to add
              <select
                className={fieldClass}
                onChange={(event) =>
                  setAddType(event.target.value as PipelineStepType)
                }
                value={addType}
              >
                {pipelineStepTypes.map((type) => (
                  <option key={type} value={type}>
                    {pipelineStepLabels[type]}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end">
              <Button onClick={addStep} type="button" variant="secondary">
                Add step
              </Button>
            </div>
          </div>

          {steps.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-600">No steps yet.</p>
          ) : (
            <ol className="mt-5 space-y-4">
              {steps.map((step, index) => (
                <li
                  className="rounded-xl border border-zinc-200 p-4"
                  key={step.id}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold">
                      {index + 1}. {pipelineStepLabels[step.type]}
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        disabled={index === 0}
                        onClick={() => moveStep(index, -1)}
                        type="button"
                        variant="ghost"
                      >
                        Move up
                      </Button>
                      <Button
                        disabled={index === steps.length - 1}
                        onClick={() => moveStep(index, 1)}
                        type="button"
                        variant="ghost"
                      >
                        Move down
                      </Button>
                      <Button
                        onClick={() =>
                          setSteps((current) =>
                            current.filter((entry) => entry.id !== step.id),
                          )
                        }
                        type="button"
                        variant="ghost"
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                  <RecipeStepFields
                    onChange={(next) =>
                      setSteps((current) =>
                        current.map((entry) =>
                          entry.id === step.id ? next : entry,
                        ),
                      )
                    }
                    step={step}
                  />
                </li>
              ))}
            </ol>
          )}

          {mode === "single" ? (
            <div className="mt-5 hidden justify-end md:flex">
              <Button disabled={!canRun} onClick={runPipeline} type="button">
                Run recipe
              </Button>
            </div>
          ) : null}
        </section>

        <section className="mt-6 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-black">Save settings on this device</h2>
          <p className="mt-2 text-sm leading-6 text-zinc-600">
            Optional. Only step types and non-secret options are stored. PDFs,
            filenames, and passwords are never written to localStorage.
            Downloading JSON exports the same recipe settings to a local file.
            Importing a JSON file only reads it in this tab; it does not save or
            run the recipe.
          </p>
          <label className="mt-4 flex min-h-11 items-center gap-3 text-sm font-bold">
            <input
              checked={optedIn}
              className="size-4 accent-red-600"
              onChange={(event) => {
                setRecipeStorageOptIn(event.target.checked);
              }}
              type="checkbox"
            />
            Save recipe settings on this device
          </label>
          <label className="mt-4 block text-sm font-bold">
            Recipe name
            <input
              className={fieldClass}
              onChange={(event) => setRecipeName(event.target.value)}
              type="text"
              value={recipeName}
            />
          </label>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button
              disabled={!optedIn || steps.length === 0}
              onClick={persistRecipe}
              type="button"
              variant="secondary"
            >
              Save recipe
            </Button>
            <Button
              disabled={steps.length === 0}
              onClick={exportRecipeJson}
              type="button"
              variant="secondary"
            >
              Download recipe JSON
            </Button>
          </div>
          <label className="mt-5 block text-sm font-bold">
            Import recipe JSON
            <input
              accept=".json,application/json"
              className={fieldClass}
              disabled={isReadingImport || isBusy}
              onChange={(event) => void selectRecipeJson(event)}
              type="file"
            />
          </label>
          {isReadingImport ? (
            <p className="mt-2 text-sm text-zinc-600">Reading recipe JSON…</p>
          ) : null}
          {pendingImport ? (
            <div className="mt-5 rounded-xl border border-zinc-300 bg-zinc-50 p-4">
              <h3 className="font-bold">Review imported recipe</h3>
              <p className="mt-2 text-sm leading-6 text-zinc-700">
                {pendingImport.recipe.name} from {pendingImport.filename}.
                Applying this replaces the steps in the editor. It will not run
                or save automatically.
              </p>
              <ol className="mt-3 space-y-3">
                {pendingImport.recipe.steps.map((step, index) => (
                  <li
                    className="rounded-lg border border-zinc-200 bg-white p-3"
                    key={step.id}
                  >
                    <span className="text-sm font-bold">
                      {index + 1}. {pipelineStepLabels[step.type]}
                    </span>
                    {recipeStepOptions(step).length > 0 ? (
                      <dl className="mt-2 space-y-1 text-sm text-zinc-700">
                        {recipeStepOptions(step).map(([key, value]) => (
                          <div className="flex flex-wrap gap-x-2" key={key}>
                            <dt className="font-semibold">{key}:</dt>
                            <dd className="break-all">{value}</dd>
                          </div>
                        ))}
                      </dl>
                    ) : null}
                  </li>
                ))}
              </ol>
              {pendingImport.recipe.steps.some(
                (step) => step.type === "password-protect-pdf",
              ) ? (
                <p className="mt-3 text-sm leading-6 text-zinc-700">
                  Enter a new password in the editor before running this recipe.
                </p>
              ) : null}
              {mode === "batch" &&
              pendingImport.recipe.steps.some(
                (step) => step.type === "merge-pdf",
              ) ? (
                <p className="mt-3 text-sm leading-6 text-zinc-700">
                  Merge PDFs requires One output / merge mode.
                </p>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-3">
                <Button onClick={applyImportedRecipe} type="button">
                  Apply imported recipe
                </Button>
                <Button
                  onClick={() => setPendingImport(null)}
                  type="button"
                  variant="secondary"
                >
                  Cancel import
                </Button>
              </div>
            </div>
          ) : null}
          {savedRecipes.length > 0 ? (
            <ul className="mt-4 space-y-2">
              {savedRecipes.map((recipe) => (
                <li
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-2"
                  key={recipe.id}
                >
                  <span className="text-sm font-semibold">{recipe.name}</span>
                  <div className="flex gap-2">
                    <Button
                      onClick={() => loadRecipe(recipe)}
                      type="button"
                      variant="ghost"
                    >
                      Load
                    </Button>
                    <Button
                      onClick={() => {
                        deleteRecipe(recipe.id);
                      }}
                      type="button"
                      variant="ghost"
                    >
                      Delete
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      </WorkspaceOptions>

      {localError ? (
        <div className="mt-8">
          <ErrorState description={localError} title="Recipe blocked" />
        </div>
      ) : null}

      {mode === "batch" ? (
        <BatchRecipeWorkspace files={files} steps={steps} />
      ) : null}

      {mode === "single" &&
      state.status !== "idle" &&
      state.status !== "success" ? (
        <div className="mt-8">
          <ProcessingCard
            onCancel={cancel}
            onRetry={retry}
            onReset={reset}
            state={state}
          />
        </div>
      ) : null}

      {mode === "single" &&
      state.status === "success" &&
      state.result?.outputBytes ? (
        <div className="mt-8">
          <DownloadResultCard
            description={`${state.result.fileCount} file${state.result.fileCount === 1 ? "" : "s"} processed into ${state.result.totalPages} pages.`}
            downloadLabel="Download PDF"
            needsReview={
              state.result.outputCheckReport
                ? outputNeedsReview(state.result.outputCheckReport)
                : false
            }
            onDownload={() =>
              createDownload(
                new Blob([state.result!.outputBytes!], {
                  type: "application/pdf",
                }),
                { filename: state.result?.filename ?? "recipe.pdf" },
              )
            }
            onProcessAnother={processAnother}
            title={
              state.result.outputCheckReport &&
              outputNeedsReview(state.result.outputCheckReport)
                ? "Review the recipe PDF"
                : "Your recipe PDF is ready"
            }
          >
            {state.result.redactionCheck ? (
              <RedactionCheckNotice result={state.result.redactionCheck} />
            ) : null}
            {state.result.outputCheckReport ? (
              <OutputCheckReportPanel report={state.result.outputCheckReport} />
            ) : null}
            {state.result.integrityTrail ? (
              <RecipeIntegrityTrailNotice trail={state.result.integrityTrail} />
            ) : null}
          </DownloadResultCard>
        </div>
      ) : null}

      {previewFile ? <PdfViewer file={previewFile} /> : null}
      <div className="mt-7">
        <PrivacyNotice />
      </div>
      {mode === "single" ? (
        <MobileActionBar
          disabled={!canRun}
          label="Run recipe"
          onClick={runPipeline}
        />
      ) : null}
    </div>
  );
}

function isPdfFile(file: File) {
  return (
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
  );
}

function createLocalId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `recipe-${Date.now()}`;
}

function recipeStepOptions(step: RecipeStep): Array<[string, string]> {
  return Object.entries(step)
    .filter(([key]) => key !== "id" && key !== "type")
    .map(([key, value]) => [
      key,
      typeof value === "object" ? JSON.stringify(value) : String(value),
    ]);
}
