import { describe, expect, it, vi } from "vitest";
import { clearDevelopmentAppCache } from "@/lib/pwa/development-cache";

function fixtures() {
  const own = { scriptURL: "https://example.test/sw.js" };
  const unregister = vi.fn().mockResolvedValue(true);
  const otherUnregister = vi.fn().mockResolvedValue(true);
  const serviceWorker = {
    controller: own,
    getRegistrations: vi.fn().mockResolvedValue([
      { active: own, waiting: null, installing: null, unregister },
      {
        active: { scriptURL: "https://example.test/another-app/sw.js" },
        waiting: null,
        installing: null,
        unregister: otherUnregister,
      },
    ]),
  } as unknown as ServiceWorkerContainer;
  const cacheStorage = {
    keys: vi
      .fn()
      .mockResolvedValue([
        "pdfforge-shell-v5",
        "pdfforge-offline-v1-saved",
        "other-app-cache",
      ]),
    delete: vi.fn().mockResolvedValue(true),
  } as unknown as CacheStorage;
  return {
    serviceWorker,
    cacheStorage,
    unregister,
    otherUnregister,
    origin: "https://example.test",
  };
}

describe("development app cache", () => {
  it("releases PDFForge's controller and public caches without removing other apps", async () => {
    const state = fixtures();
    expect(await clearDevelopmentAppCache(state)).toBe(true);
    expect(state.unregister).toHaveBeenCalledOnce();
    expect(state.otherUnregister).not.toHaveBeenCalled();
    expect(state.cacheStorage.delete).toHaveBeenCalledWith("pdfforge-shell-v5");
    expect(state.cacheStorage.delete).toHaveBeenCalledWith(
      "pdfforge-offline-v1-saved",
    );
    expect(state.cacheStorage.delete).not.toHaveBeenCalledWith(
      "other-app-cache",
    );
  });

  it("does not reload when another service worker controls the page", async () => {
    const state = fixtures();
    Object.assign(state.serviceWorker, {
      controller: { scriptURL: "https://example.test/other/sw.js" },
    });
    expect(await clearDevelopmentAppCache(state)).toBe(false);
  });

  it("can release the controller when Cache Storage is unavailable", async () => {
    const state = fixtures();
    vi.mocked(state.cacheStorage.keys).mockRejectedValue(
      new Error("Storage denied"),
    );
    expect(await clearDevelopmentAppCache(state)).toBe(true);
  });

  it("does not trigger a reload when unregistering fails", async () => {
    const state = fixtures();
    state.unregister.mockRejectedValue(new Error("Registration denied"));
    await expect(clearDevelopmentAppCache(state)).rejects.toThrow(
      "Registration denied",
    );
  });

  it("works without service-worker support", async () => {
    expect(
      await clearDevelopmentAppCache({ origin: "https://example.test" }),
    ).toBe(false);
  });
});
