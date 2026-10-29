import {
  getDeviceMemoryGb,
  getHeapPressureRatio,
} from "@/lib/performance/memory";
import { throwIfAborted } from "@/lib/performance/job-queue";

const MiB = 1024 * 1024;
export class ResourceLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ResourceLimitError";
  }
}
export type ResourceLimits = {
  workingBytes: number;
  outputBytes: number;
  canvasPixels: number;
  imagePixels: number;
  canvasEdge: number;
  maxPages: number;
};
export function resourceLimitsFor(memoryGb: number | null): ResourceLimits {
  const low = memoryGb !== null && memoryGb <= 4;
  const high = memoryGb !== null && memoryGb >= 8;
  return {
    workingBytes: (low ? 128 : high ? 512 : 256) * MiB,
    outputBytes: (low ? 64 : high ? 192 : 128) * MiB,
    canvasPixels: low ? 4_000_000 : 8_000_000,
    imagePixels: low ? 16_000_000 : 32_000_000,
    canvasEdge: 4096,
    maxPages: 2000,
  };
}
export function getResourceLimits() {
  return resourceLimitsFor(getDeviceMemoryGb());
}

export function boundedRenderScale(
  width: number,
  height: number,
  requested = 1,
  limits = getResourceLimits(),
) {
  if (
    ![width, height, requested].every(
      (value) => Number.isFinite(value) && value > 0,
    )
  )
    throw new ResourceLimitError(
      "This page has invalid dimensions. Repair the PDF or choose another file.",
    );
  return Math.min(
    requested,
    limits.canvasEdge / width,
    limits.canvasEdge / height,
    Math.sqrt(limits.canvasPixels / (width * height)),
  );
}

export function assertOutputBudget(
  bytes: number,
  limits = getResourceLimits(),
) {
  if (!Number.isFinite(bytes) || bytes > limits.outputBytes)
    throw new ResourceLimitError(
      `This output exceeds the local ${Math.round(limits.outputBytes / MiB)} MB output budget. Split the job into smaller parts or choose a smaller export.`,
    );
}

export function resourceCheckpoint(signal?: AbortSignal) {
  throwIfAborted(signal);
  const pressure = getHeapPressureRatio();
  if (pressure !== null && pressure >= 0.9)
    throw new ResourceLimitError(
      "Browser memory is nearly full. Close other work, split this document, then retry.",
    );
}
