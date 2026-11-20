import { expect, it, vi } from "vitest";
import { createDownload } from "@/lib/files/create-download";
import { ObjectUrlManager } from "@/lib/files/object-url-manager";

it("keeps the PDF blob available after the click and subsequently releases it", () => {
  vi.useFakeTimers();
  try {
    const manager = new ObjectUrlManager();
    const create = vi
      .spyOn(manager, "create")
      .mockReturnValue("blob:local-pdf");
    const revoke = vi.spyOn(manager, "revoke").mockImplementation(() => {});
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const pdf = new Blob(["%PDF-"], { type: "application/pdf" });
    createDownload(pdf, { filename: "report.pdf", manager });
    expect(create).toHaveBeenCalledWith(pdf);
    expect(click).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(1000);
    expect(revoke).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledExactlyOnceWith("blob:local-pdf");
  } finally {
    vi.restoreAllMocks();
    vi.useRealTimers();
  }
});
