import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useLocalOperation } from "@/hooks/use-local-operation";
import { localJobQueue } from "@/lib/performance/job-queue";

describe("local operation lifecycle", () => {
  it("discards a cancelled result, holds its lease until settle, and supports retry", async () => {
    const hook = renderHook(() => useLocalOperation());
    let finish!: (result: number) => void;
    let running!: Promise<number | undefined>;
    act(() => {
      running = hook.result.current.run(
        [],
        "pdf",
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
    });
    await waitFor(() => expect(finish).toBeTypeOf("function"));
    act(() => hook.result.current.cancel());
    expect(localJobQueue.getSnapshot().active).toBe("pdf");
    await act(async () => {
      finish(42);
      expect(await running).toBeUndefined();
    });
    expect(localJobQueue.getSnapshot().active).toBeNull();
    expect(hook.result.current.state.phase).toBe("cancelled");
    await act(async () =>
      expect(await hook.result.current.run([], "pdf", async () => 7)).toBe(7),
    );
    hook.unmount();
  });

  it("suppresses stale output on selection replacement and releases failed jobs", async () => {
    const hook = renderHook(({ selected }) => useLocalOperation(selected), {
      initialProps: { selected: "first" },
    });
    let finish!: (value: number) => void;
    let running!: Promise<number | undefined>;
    act(() => {
      running = hook.result.current.run(
        [],
        "pdf",
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
    });
    await waitFor(() => expect(finish).toBeTypeOf("function"));
    hook.rerender({ selected: "second" });
    await act(async () => {
      finish(1);
      expect(await running).toBeUndefined();
    });
    await act(async () => {
      await expect(
        hook.result.current.run([], "pdf", async () => {
          throw Error("synthetic failure");
        }),
      ).rejects.toThrow("synthetic failure");
    });
    expect(localJobQueue.getSnapshot().active).toBeNull();
    hook.unmount();
  });
});
