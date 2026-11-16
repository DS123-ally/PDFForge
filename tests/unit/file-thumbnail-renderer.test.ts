import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const pdfjs = vi.hoisted(() => ({ getDocument: vi.fn() }));
vi.mock("@/lib/pdf/pdfjs", () => ({
  getPdfJs: vi.fn(async () => pdfjs),
}));

import { renderPdfFileThumbnail } from "@/lib/pdf/file-thumbnail";

const pendingRenders: Array<() => void> = [];
const jobs: Promise<void>[] = [];

function deferredRender() {
  let resolve!: () => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<void>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  pendingRenders.push(resolve);
  return { promise, resolve, reject };
}

function makeFile(name = "report.pdf") {
  const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);
  const file = new File([bytes], name, { type: "application/pdf" });
  const read = vi.fn(async () => bytes.buffer.slice(0));
  Object.defineProperty(file, "arrayBuffer", { value: read });
  return { file, read, bytes };
}

function makeCanvas() {
  const canvas = document.createElement("canvas");
  const context = {
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    setTransform: vi.fn(),
    fillStyle: "",
  } as unknown as CanvasRenderingContext2D;
  vi.spyOn(canvas, "getContext").mockReturnValue(context);
  return canvas;
}

function makeDocument(
  options: {
    width?: number;
    height?: number;
    render?: ReturnType<typeof deferredRender>;
  } = {},
) {
  const render = options.render;
  const task = {
    promise: render?.promise ?? Promise.resolve(),
    cancel: vi.fn(() => {
      const error = new Error("Rendering cancelled");
      error.name = "RenderingCancelledException";
      render?.reject(error);
    }),
  };
  const page = {
    getViewport: vi.fn(({ scale }: { scale: number }) => ({
      width: (options.width ?? 612) * scale,
      height: (options.height ?? 792) * scale,
    })),
    render: vi.fn(
      (options: { viewport: { width: number; height: number } }) => {
        void options;
        return task;
      },
    ),
    cleanup: vi.fn(),
  };
  const document = { getPage: vi.fn(async () => page) };
  const loading = {
    promise: Promise.resolve(document),
    destroy: vi.fn(async () => {}),
  };
  return { task, page, document, loading };
}

function start(
  file: File,
  canvas = makeCanvas(),
  signal = new AbortController().signal,
) {
  const job = renderPdfFileThumbnail(file, canvas, signal);
  jobs.push(job);
  return job;
}

describe("uploaded PDF first-page rendering", () => {
  beforeEach(() => {
    pdfjs.getDocument.mockReset();
  });

  afterEach(async () => {
    for (const resolve of pendingRenders.splice(0)) resolve();
    await Promise.allSettled(jobs.splice(0));
    vi.restoreAllMocks();
  });

  it.each([
    [612, 792],
    [1200, 400],
  ])(
    "renders page one locally and fits a %s by %s page without stretching",
    async (width, height) => {
      const source = makeFile();
      const canvas = makeCanvas();
      const pdf = makeDocument({ width, height });
      pdfjs.getDocument.mockReturnValue(pdf.loading);

      await start(source.file, canvas);

      expect(source.read).toHaveBeenCalledOnce();
      const request = pdfjs.getDocument.mock.calls[0][0];
      expect(request.data).toEqual(source.bytes);
      expect(request).not.toHaveProperty("url");
      expect(request).toMatchObject({
        disableAutoFetch: true,
        disableStream: true,
        useWorkerFetch: false,
        standardFontDataUrl: "/pdf-standard-fonts/",
      });
      expect(pdf.document.getPage).toHaveBeenCalledWith(1);
      const viewport = pdf.page.render.mock.calls[0][0]?.viewport;
      expect(viewport.width).toBeGreaterThan(0);
      expect(viewport.height).toBeGreaterThan(0);
      expect(viewport.width).toBeLessThanOrEqual(128);
      expect(viewport.height).toBeLessThanOrEqual(168);
      expect(viewport.width / viewport.height).toBeCloseTo(width / height, 3);
      expect(pdf.page.cleanup).toHaveBeenCalledOnce();
      expect(pdf.loading.destroy).toHaveBeenCalledOnce();
    },
  );

  it("releases page and document resources when rendering fails", async () => {
    const rendering = deferredRender();
    const pdf = makeDocument({ render: rendering });
    pdfjs.getDocument.mockReturnValue(pdf.loading);
    const job = start(makeFile().file);
    const failed = expect(job).rejects.toThrow("Render failed");
    await vi.waitFor(() => expect(pdf.page.render).toHaveBeenCalledOnce());
    rendering.reject(new Error("Render failed"));

    await failed;
    expect(pdf.page.cleanup).toHaveBeenCalledOnce();
    expect(pdf.loading.destroy).toHaveBeenCalledOnce();
  });

  it("destroys the loading task if a PDF cannot be opened", async () => {
    const failure = Promise.reject(new Error("Cannot open PDF"));
    // Attach a handler before the async renderer reaches the loading task.
    void failure.catch(() => undefined);
    const loading = { promise: failure, destroy: vi.fn(async () => {}) };
    pdfjs.getDocument.mockReturnValue(loading);

    await expect(start(makeFile().file)).rejects.toThrow("Cannot open PDF");
    expect(loading.destroy).toHaveBeenCalledOnce();
  });

  it("cancels an active render and destroys its document once when removed", async () => {
    const rendering = deferredRender();
    const pdf = makeDocument({ render: rendering });
    const controller = new AbortController();
    pdfjs.getDocument.mockReturnValue(pdf.loading);
    const job = start(makeFile().file, makeCanvas(), controller.signal);
    const cancelled = expect(job).rejects.toBeDefined();
    await vi.waitFor(() => expect(pdf.page.render).toHaveBeenCalledOnce());

    controller.abort();
    await cancelled;
    expect(pdf.task.cancel).toHaveBeenCalledOnce();
    expect(pdf.loading.destroy).toHaveBeenCalledOnce();
  });

  it("loads and renders only one uploaded PDF at a time", async () => {
    const firstRender = deferredRender();
    const first = makeDocument({ render: firstRender });
    const second = makeDocument();
    const firstSource = makeFile("first.pdf");
    const secondSource = makeFile("second.pdf");
    pdfjs.getDocument
      .mockReturnValueOnce(first.loading)
      .mockReturnValueOnce(second.loading);
    const firstJob = start(firstSource.file);
    await vi.waitFor(() => expect(first.page.render).toHaveBeenCalledOnce());
    const secondJob = start(secondSource.file);

    expect(secondSource.read).not.toHaveBeenCalled();
    expect(pdfjs.getDocument).toHaveBeenCalledOnce();
    firstRender.resolve();
    await Promise.all([firstJob, secondJob]);
    expect(secondSource.read).toHaveBeenCalledOnce();
    expect(second.page.render).toHaveBeenCalledOnce();
    expect(first.loading.destroy).toHaveBeenCalledOnce();
    expect(second.loading.destroy).toHaveBeenCalledOnce();
  });

  it("does not read or open a queued file after its thumbnail is removed", async () => {
    const firstRender = deferredRender();
    const first = makeDocument({ render: firstRender });
    pdfjs.getDocument.mockReturnValue(first.loading);
    const firstJob = start(makeFile("first.pdf").file);
    await vi.waitFor(() => expect(first.page.render).toHaveBeenCalledOnce());
    const source = makeFile("removed.pdf");
    const controller = new AbortController();
    const queued = start(source.file, makeCanvas(), controller.signal);
    const cancelled = expect(queued).rejects.toMatchObject({
      name: "AbortError",
    });

    controller.abort();
    firstRender.resolve();
    await Promise.all([firstJob, cancelled]);
    expect(source.read).not.toHaveBeenCalled();
    expect(pdfjs.getDocument).toHaveBeenCalledOnce();
  });
});
