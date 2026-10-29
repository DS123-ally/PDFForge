import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { usePdfWorkerProcessor } from "@/hooks/use-pdf-worker-processor";
import { localJobQueue } from "@/lib/performance/job-queue";
import type { LocalUploadedFile } from "@/components/pdf/file-uploader";

const mocks = vi.hoisted(() => ({
  construct: vi.fn(),
  prepare: vi.fn(),
  terminate: vi.fn(),
}));
vi.mock("@/lib/workers/pdf-worker-client", () => ({
  PdfWorkerClient: class {
    constructor() {
      mocks.construct();
    }
    prepare = mocks.prepare;
    terminate = mocks.terminate;
    setHandler() {}
  },
}));
afterEach(() => vi.clearAllMocks());

describe("PDF worker startup cancellation", () => {
  it("never creates a late worker after cancellation during a file read; retry starts normally", async () => {
    let finish!: (bytes: ArrayBuffer) => void;
    const file = new File(["synthetic"], "local.pdf");
    vi.spyOn(file, "arrayBuffer").mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const selected = [
      { id: "file", file, previewUrl: "blob:local" },
    ] as LocalUploadedFile[];
    const hook = renderHook(() => usePdfWorkerProcessor());
    let running!: Promise<void>;
    act(() => {
      running = hook.result.current.start(selected, "merge");
    });
    await waitFor(() => expect(finish).toBeTypeOf("function"));
    act(() => hook.result.current.cancel());
    expect(localJobQueue.getSnapshot().active).toBe("pdf");
    await act(async () => {
      finish(new ArrayBuffer(4));
      await running;
    });
    expect(mocks.construct).not.toHaveBeenCalled();
    expect(localJobQueue.getSnapshot().active).toBeNull();
    act(() => hook.result.current.retry());
    await waitFor(() => expect(mocks.prepare).toHaveBeenCalledOnce());
    hook.unmount();
    await Promise.resolve();
    expect(localJobQueue.getSnapshot().active).toBeNull();
  });
});
