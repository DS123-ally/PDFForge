"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  localJobQueue,
  isJobCancelled,
  throwIfAborted,
  yieldToBrowser,
  type LocalJobKind,
} from "@/lib/performance/job-queue";
import { assertWorkload } from "@/lib/performance/preflight";
import { resourceCheckpoint } from "@/lib/performance/resource-limits";
import { registerTemporaryCleanup } from "@/lib/privacy/temporary-data";

export type LocalOperationState = {
  phase:
    | "idle"
    | "queued"
    | "running"
    | "cancelling"
    | "cancelled"
    | "complete"
    | "error";
  message: string;
  progress?: number;
};
export type OperationContext = {
  signal: AbortSignal;
  report: (completed: number, total: number, message: string) => void;
  checkpoint: () => Promise<void>;
};

export function useLocalOperation(
  selection?: unknown,
  secondarySelection?: unknown,
) {
  const [state, setState] = useState<LocalOperationState>({
    phase: "idle",
    message: "",
  });
  const active = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const unregister = registerTemporaryCleanup(() => active.current?.abort());
    return () => {
      mounted.current = false;
      active.current?.abort();
      unregister();
    };
  }, []);
  useEffect(
    () => () => {
      active.current?.abort();
    },
    [selection, secondarySelection],
  );

  const cancel = useCallback(() => {
    if (!active.current) return;
    active.current.abort();
    setState({
      phase: "cancelling",
      message: "Stopping local work and releasing resources…",
    });
  }, []);

  const run = useCallback(
    async <T>(
      files: readonly File[],
      kind: LocalJobKind,
      work: (context: OperationContext) => Promise<T>,
      controller = new AbortController(),
    ): Promise<T | undefined> => {
      if (active.current)
        throw new Error(
          "This tool is still finishing a local job. Wait for it to stop before retrying.",
        );
      active.current = controller;
      const update = (next: LocalOperationState) => {
        if (mounted.current && active.current === controller) setState(next);
      };
      update({ phase: "queued", message: "Preparing local job…" });
      let lease: Awaited<ReturnType<typeof localJobQueue.acquire>> | undefined;
      try {
        lease = await localJobQueue.acquire(
          kind,
          controller.signal,
          (position) =>
            update({
              phase: "queued",
              message: `Waiting for another local job · queue position ${position}`,
            }),
        );
        throwIfAborted(controller.signal);
        assertWorkload(files, kind);
        resourceCheckpoint(controller.signal);
        update({ phase: "running", message: "Processing locally" });
        await yieldToBrowser(controller.signal);
        const result = await work({
          signal: controller.signal,
          report: (completed, total, message) => {
            if (!controller.signal.aborted)
              update({
                phase: "running",
                message,
                progress:
                  total > 0
                    ? Math.min(100, Math.max(0, (completed / total) * 100))
                    : undefined,
              });
          },
          checkpoint: async () => {
            resourceCheckpoint(controller.signal);
            await yieldToBrowser(controller.signal);
          },
        });
        throwIfAborted(controller.signal);
        update({ phase: "complete", message: "Local job complete" });
        return result;
      } catch (error) {
        if (isJobCancelled(error) || controller.signal.aborted) {
          update({
            phase: "cancelled",
            message: "Local job cancelled. No partial output is offered.",
          });
          return undefined;
        }
        update({
          phase: "error",
          message:
            error instanceof Error
              ? error.message
              : "This local job could not finish.",
        });
        throw error;
      } finally {
        lease?.release();
        if (active.current === controller) active.current = null;
      }
    },
    [],
  );

  return {
    run,
    cancel,
    state,
    busy: ["queued", "running", "cancelling"].includes(state.phase),
  };
}
