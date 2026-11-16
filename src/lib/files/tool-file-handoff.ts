import { registerTemporaryCleanup } from "@/lib/privacy/temporary-data";

let pending: { toolSlug: string; files: File[] } | null = null;
let expiry: ReturnType<typeof setTimeout> | null = null;
let unregisterCleanup: (() => void) | null = null;

export function clearToolFiles() {
  pending = null;
  if (expiry !== null) clearTimeout(expiry);
  expiry = null;
  unregisterCleanup?.();
  unregisterCleanup = null;
}

/** Keep raw File references for one client navigation, never URLs or browser storage. */
export function stageToolFiles(toolSlug: string, files: readonly File[]) {
  clearToolFiles();
  if (!files.length) return;
  pending = { toolSlug, files: [...files] };
  unregisterCleanup = registerTemporaryCleanup(clearToolFiles);
  expiry = setTimeout(clearToolFiles, 60_000);
}

export function takeToolFiles(toolSlug: string): File[] | null {
  if (pending?.toolSlug !== toolSlug) return null;
  const files = pending.files;
  clearToolFiles();
  return files;
}
