export type LocalJobKind =
  | "preflight"
  | "pdf"
  | "render"
  | "ocr"
  | "conversion"
  | "compare"
  | "annotation"
  | "batch";
export type QueueSnapshot = { active: LocalJobKind | null; waiting: number };
const idle: QueueSnapshot = { active: null, waiting: 0 };

export function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted)
    throw new DOMException("Local processing cancelled.", "AbortError");
}
export function isJobCancelled(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AbortError"
  );
}
export async function yieldToBrowser(signal?: AbortSignal) {
  throwIfAborted(signal);
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  throwIfAborted(signal);
}

type Lease = { release: () => void };
type Pending = {
  kind: LocalJobKind;
  signal?: AbortSignal;
  position?: (position: number) => void;
  resolve: (lease: Lease) => void;
  reject: (error: unknown) => void;
  cancel: () => void;
};

/** One heavy operation per tab. Aborting active work does not release its lease. */
export class LocalJobQueue {
  private pending: Pending[] = [];
  private active: Pending | null = null;
  private snapshot = idle;
  private listeners = new Set<() => void>();
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getSnapshot = () => this.snapshot;
  getServerSnapshot = () => idle;

  acquire(
    kind: LocalJobKind,
    signal?: AbortSignal,
    position?: (position: number) => void,
  ): Promise<Lease> {
    throwIfAborted(signal);
    if (this.pending.length >= 32)
      return Promise.reject(
        new Error(
          "Too many local jobs are waiting. Finish or cancel a job and try again.",
        ),
      );
    return new Promise((resolve, reject) => {
      const entry: Pending = {
        kind,
        signal,
        position,
        resolve,
        reject,
        cancel: () => {
          const index = this.pending.indexOf(entry);
          if (index < 0) return;
          this.pending.splice(index, 1);
          signal?.removeEventListener("abort", entry.cancel);
          reject(new DOMException("Local processing cancelled.", "AbortError"));
          this.publish();
        },
      };
      signal?.addEventListener("abort", entry.cancel, { once: true });
      this.pending.push(entry);
      this.drain();
    });
  }

  private drain() {
    if (!this.active) {
      const next = this.pending.shift();
      if (next) {
        this.active = next;
        next.signal?.removeEventListener("abort", next.cancel);
        let released = false;
        next.resolve({
          release: () => {
            if (released) return;
            released = true;
            if (this.active === next) this.active = null;
            this.drain();
          },
        });
      }
    }
    this.publish();
  }

  private publish() {
    this.snapshot =
      this.active || this.pending.length
        ? { active: this.active?.kind ?? null, waiting: this.pending.length }
        : idle;
    this.pending.forEach((entry, index) => entry.position?.(index + 1));
    this.listeners.forEach((listener) => listener());
  }
}

export const localJobQueue = new LocalJobQueue();
