import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearToolFiles,
  stageToolFiles,
  takeToolFiles,
} from "@/lib/files/tool-file-handoff";
import { runTemporaryCleanup } from "@/lib/privacy/temporary-data";

function pdf(name: string) {
  return new File(["%PDF-1.7\nlocal test file"], name, {
    type: "application/pdf",
  });
}

describe("in-memory tool file handoff", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-16T12:00:00Z"));
    clearToolFiles();
  });

  afterEach(() => {
    clearToolFiles();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("hands off the original File objects without storage or a network request", () => {
    const first = pdf("first.pdf");
    const second = pdf("second.pdf");
    const storage = vi.spyOn(Storage.prototype, "setItem");
    const network = vi.spyOn(globalThis, "fetch");

    stageToolFiles("merge-pdf", [first, second]);
    const files = takeToolFiles("merge-pdf");

    expect(files).toHaveLength(2);
    expect(files?.[0]).toBe(first);
    expect(files?.[1]).toBe(second);
    expect(files?.every((file) => file instanceof File)).toBe(true);
    expect(storage).not.toHaveBeenCalled();
    expect(network).not.toHaveBeenCalled();
  });

  it("leaves the batch available when another tool asks for it", () => {
    const file = pdf("source.pdf");
    stageToolFiles("split-pdf", [file]);

    expect(takeToolFiles("compress-pdf")).toBeNull();
    expect(takeToolFiles("split-pdf")?.[0]).toBe(file);
  });

  it("consumes a batch only once", () => {
    stageToolFiles("compress-pdf", [pdf("source.pdf")]);

    expect(takeToolFiles("compress-pdf")).toHaveLength(1);
    expect(takeToolFiles("compress-pdf")).toBeNull();
  });

  it("replaces an older pending batch with the latest selection", () => {
    const latest = pdf("latest.pdf");
    stageToolFiles("merge-pdf", [pdf("old.pdf")]);
    stageToolFiles("password-protect-pdf", [latest]);

    expect(takeToolFiles("merge-pdf")).toBeNull();
    expect(takeToolFiles("password-protect-pdf")?.[0]).toBe(latest);
  });

  it("keeps a batch available until its expiry", () => {
    const file = pdf("source.pdf");
    stageToolFiles("split-pdf", [file]);
    vi.advanceTimersByTime(59_999);

    expect(takeToolFiles("split-pdf")?.[0]).toBe(file);
  });

  it("drops an unclaimed batch after sixty seconds", () => {
    stageToolFiles("split-pdf", [pdf("source.pdf")]);
    vi.advanceTimersByTime(60_000);

    expect(takeToolFiles("split-pdf")).toBeNull();
  });

  it("releases a pending batch when the application's temporary data is cleared", () => {
    stageToolFiles("merge-pdf", [pdf("private.pdf")]);
    runTemporaryCleanup();

    expect(takeToolFiles("merge-pdf")).toBeNull();
  });

  it("allows the caller to explicitly clear a pending handoff", () => {
    stageToolFiles("merge-pdf", [pdf("source.pdf")]);
    clearToolFiles();

    expect(takeToolFiles("merge-pdf")).toBeNull();
  });
});
