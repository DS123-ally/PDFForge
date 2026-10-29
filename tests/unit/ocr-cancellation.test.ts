import { afterEach, describe, expect, it, vi } from "vitest";
import { recognizeImage, terminateOcrWorker } from "@/lib/scan/ocr";

const mock = vi.hoisted(() => ({
  recognize: vi.fn(),
  terminate: vi.fn(async () => undefined),
}));
vi.mock("tesseract.js", () => ({ createWorker: vi.fn(async () => mock) }));
afterEach(async () => {
  await terminateOcrWorker();
  vi.clearAllMocks();
});

describe("OCR cancellation", () => {
  it("terminates a running recognizer even when recognition never settles", async () => {
    mock.recognize.mockReturnValueOnce(new Promise(() => {}));
    const controller = new AbortController();
    const result = recognizeImage(
      new Blob(["synthetic"]),
      controller.signal,
    ).catch((error: Error) => error);
    await vi.waitFor(() => expect(mock.recognize).toHaveBeenCalledOnce());
    controller.abort();
    expect(await result).toMatchObject({ name: "AbortError" });
    expect(mock.terminate).toHaveBeenCalledOnce();
    mock.recognize.mockResolvedValueOnce({ data: { blocks: [] } });
    await expect(recognizeImage(new Blob(["synthetic"]))).resolves.toEqual([]);
  });

  it("does not load OCR for an already cancelled request", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      recognizeImage(new Blob(), controller.signal),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(mock.recognize).not.toHaveBeenCalled();
  });
});
