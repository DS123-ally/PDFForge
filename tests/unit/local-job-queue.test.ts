import { describe, expect, it } from "vitest";
import { LocalJobQueue } from "@/lib/performance/job-queue";

describe("shared local job queue", () => {
  it("runs FIFO with one active lease and removes cancelled waiters", async () => {
    const queue = new LocalJobQueue();
    const first = await queue.acquire("pdf");
    const controller = new AbortController();
    const cancelled = queue
      .acquire("ocr", controller.signal)
      .catch((error: Error) => error);
    const third = queue.acquire("render");
    expect(queue.getSnapshot()).toEqual({ active: "pdf", waiting: 2 });
    controller.abort();
    expect(await cancelled).toMatchObject({ name: "AbortError" });
    expect(queue.getSnapshot().waiting).toBe(1);
    first.release();
    const next = await third;
    expect(queue.getSnapshot().active).toBe("render");
    first.release();
    expect(queue.getSnapshot().active).toBe("render");
    next.release();
    expect(queue.getSnapshot()).toEqual({ active: null, waiting: 0 });
  });

  it("holds an aborted active job until its work actually stops", async () => {
    const queue = new LocalJobQueue();
    const controller = new AbortController();
    const first = await queue.acquire("conversion", controller.signal);
    let started = false;
    const waiting = queue.acquire("preflight").then((lease) => {
      started = true;
      return lease;
    });
    controller.abort();
    await Promise.resolve();
    expect(started).toBe(false);
    expect(queue.getSnapshot().active).toBe("conversion");
    first.release();
    (await waiting).release();
    expect(started).toBe(true);
  });

  it("uses a stable server snapshot and bounds the pending queue", async () => {
    const queue = new LocalJobQueue();
    expect(queue.getServerSnapshot()).toBe(queue.getSnapshot());
    const active = await queue.acquire("pdf");
    const controllers = Array.from({ length: 32 }, () => new AbortController());
    const pending = controllers.map((controller) =>
      queue.acquire("pdf", controller.signal).catch(() => undefined),
    );
    await expect(queue.acquire("pdf")).rejects.toThrow(/too many/i);
    controllers.forEach((controller) => controller.abort());
    await Promise.all(pending);
    active.release();
  });
});
