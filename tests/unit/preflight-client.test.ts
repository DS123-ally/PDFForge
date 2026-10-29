import { afterEach, describe, expect, it, vi } from "vitest";
import { preflightFile } from "@/lib/performance/preflight-client";
import { localJobQueue } from "@/lib/performance/job-queue";
import { getFilePreflight } from "@/lib/performance/preflight";

const workers: FakeWorker[] = [];
class FakeWorker {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  onmessageerror: (() => void) | null = null;
  postMessage = vi.fn();
  terminate = vi.fn();
  constructor() {
    workers.push(this);
  }
}
afterEach(() => {
  workers.length = 0;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("preflight worker lifecycle", () => {
  it("terminates cancelled checks, releases the queue and does not remember partial facts", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const file = new File(["%PDF-synthetic"], "synthetic.pdf");
    const controller = new AbortController();
    const pending = preflightFile(file, "pdf", {
      signal: controller.signal,
    }).catch((error: Error) => error);
    await vi.waitFor(() => expect(workers).toHaveLength(1));
    controller.abort();
    expect(await pending).toMatchObject({ name: "AbortError" });
    expect(workers[0].terminate).toHaveBeenCalledOnce();
    expect(localJobQueue.getSnapshot().active).toBeNull();
    expect(getFilePreflight(file)).toBeUndefined();
  });

  it("bounds a stalled worker and allows a later check after a worker error", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    vi.useFakeTimers();
    const file = new File(["%PDF-synthetic"], "synthetic.pdf");
    const pending = preflightFile(file, "pdf").catch((error: Error) => error);
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await pending).toMatchObject({ name: "ResourceLimitError" });
    expect(localJobQueue.getSnapshot().active).toBeNull();
    const retry = preflightFile(file, "pdf").catch((error: Error) => error);
    await Promise.resolve();
    workers.at(-1)!.onerror?.();
    expect(await retry).toMatchObject({ code: "read_failed" });
    expect(localJobQueue.getSnapshot().active).toBeNull();
  });
});
