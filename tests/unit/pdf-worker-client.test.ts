import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PdfWorkerClient } from "@/lib/workers/pdf-worker-client";
import { runRecipe } from "@/lib/recipes/run-recipe";
import type { PdfWorkerOptions } from "@/lib/workers/pdf-worker-types";

vi.mock("@/lib/recipes/run-recipe", () => ({
  runRecipe: vi.fn(async () => ({
    fileCount: 1,
    filename: "result.pdf",
    outputBytes: new ArrayBuffer(8),
    totalPages: 1,
  })),
}));

const workers: FakeWorker[] = [];
class FakeWorker {
  onmessage: ((event: MessageEvent) => void) | null = null;
  postMessage = vi.fn();
  terminate = vi.fn();
  constructor() {
    workers.push(this);
  }
  emit(data: unknown) {
    this.onmessage?.({ data } as MessageEvent);
  }
}
const options: PdfWorkerOptions = {
  recipe: {
    steps: [
      {
        id: "redact",
        type: "scan-redact-pii",
        confirmAllMatches: true,
        includeHiddenTextPages: true,
      },
    ],
  },
};
const files = () => [
  { id: "file", name: "source.pdf", bytes: new ArrayBuffer(8), size: 8 },
];

beforeEach(() => {
  workers.length = 0;
  vi.clearAllMocks();
  vi.stubGlobal("Worker", FakeWorker);
});
afterEach(() => vi.unstubAllGlobals());

describe("worker raster capability fallback", () => {
  it("uses the same local recipe in the tab when worker canvases are unavailable", async () => {
    const onMessage = vi.fn();
    const client = new PdfWorkerClient({ onMessage });
    const worker = workers.at(-1)!;
    client.prepare("job", files(), "recipe", options);
    worker.emit({ type: "capabilities", rasterization: false });
    await vi.waitFor(() =>
      expect(onMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "job",
          type: "complete",
          result: expect.objectContaining({ totalBytes: 8, totalPages: 1 }),
        }),
      ),
    );
    expect(runRecipe).toHaveBeenCalledOnce();
    expect(worker.postMessage).not.toHaveBeenCalled();
  });

  it("keeps redaction in capable workers and consumes capability messages internally", async () => {
    const onMessage = vi.fn();
    const client = new PdfWorkerClient({ onMessage });
    const worker = workers.at(-1)!;
    client.prepare("job", files(), "recipe", options);
    worker.emit({ type: "capabilities", rasterization: true });
    await vi.waitFor(() => expect(worker.postMessage).toHaveBeenCalled());
    expect(runRecipe).not.toHaveBeenCalled();
    expect(onMessage).not.toHaveBeenCalled();
  });

  it("does not start a fallback after cancellation or termination", async () => {
    const client = new PdfWorkerClient({ onMessage: vi.fn() });
    const worker = workers.at(-1)!;
    client.prepare("job", files(), "recipe", options);
    client.terminate();
    worker.emit({ type: "capabilities", rasterization: false });
    await Promise.resolve();
    expect(runRecipe).not.toHaveBeenCalled();
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
});
