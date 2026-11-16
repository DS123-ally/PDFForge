import { getMaxConcurrentThumbnails } from "@/lib/performance/memory";

let activeCount = 0;
const waiting: Array<() => void> = [];
let fileThumbnailTail = Promise.resolve();

/** Loading separate PDFs copies their bytes, so decode only one uploaded file at a time. */
export function runFileThumbnailTask<T>(task: () => Promise<T>): Promise<T> {
  const result = fileThumbnailTail.then(() => runThumbnailTask(task));
  fileThumbnailTail = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

export async function runThumbnailTask<T>(task: () => Promise<T>) {
  await acquireThumbnailSlot();

  try {
    return await task();
  } finally {
    releaseThumbnailSlot();
  }
}

function acquireThumbnailSlot() {
  if (activeCount < getMaxConcurrentThumbnails()) {
    activeCount += 1;
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    waiting.push(() => {
      activeCount += 1;
      resolve();
    });
  });
}

function releaseThumbnailSlot() {
  activeCount = Math.max(0, activeCount - 1);
  const next = waiting.shift();
  next?.();
}

export function resetThumbnailQueueForTests() {
  activeCount = 0;
  waiting.length = 0;
  fileThumbnailTail = Promise.resolve();
}
