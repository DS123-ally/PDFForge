import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PdfThumbnail } from "@/components/pdf/pdf-thumbnail";
import { FileListItem } from "@/components/pdf/file-list-item";
import { renderPdfFileThumbnail } from "@/lib/pdf/file-thumbnail";

vi.mock("@/lib/pdf/file-thumbnail", () => ({
  renderPdfFileThumbnail: vi.fn(),
}));

describe("uploaded PDF thumbnails", () => {
  const renderPreview = vi.mocked(renderPdfFileThumbnail);
  let observers: IntersectionObserverCallback[];
  const file = new File(["%PDF-test"], "report.pdf", {
    type: "application/pdf",
  });

  beforeEach(() => {
    observers = [];
    renderPreview.mockReset().mockResolvedValue(undefined);
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: IntersectionObserverCallback) {
          observers.push(callback);
        }
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  async function showPreviews() {
    await act(async () => {
      for (const callback of observers)
        callback(
          [{ isIntersecting: true }] as IntersectionObserverEntry[],
          {} as IntersectionObserver,
        );
    });
  }

  it("waits until the file is near the viewport before loading its preview", async () => {
    const { container } = render(<PdfThumbnail file={file} />);
    expect(renderPreview).not.toHaveBeenCalled();
    await showPreviews();
    expect(
      await screen.findByRole("img", { name: "First page of report.pdf" }),
    ).toBeInTheDocument();
    expect(renderPreview).toHaveBeenCalledWith(
      file,
      expect.any(HTMLCanvasElement),
      expect.any(AbortSignal),
    );
    expect(container.querySelector("canvas")).not.toHaveClass("hidden");
  });

  it("keeps a rendered preview with its document when rows are reordered", async () => {
    const second = new File(["%PDF-second"], "second.pdf", {
      type: "application/pdf",
    });
    function List({ files }: { files: File[] }) {
      return (
        <ul>
          {files.map((entry) => (
            <FileListItem
              file={entry}
              key={entry.name}
              name={entry.name}
              size="1 KB"
            />
          ))}
        </ul>
      );
    }
    const { rerender } = render(<List files={[file, second]} />);
    await showPreviews();
    await screen.findByRole("img", { name: "First page of second.pdf" });
    rerender(<List files={[second, file]} />);
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("second.pdf");
    expect(renderPreview).toHaveBeenCalledTimes(2);
  });

  it("cancels an in-flight preview and clears its canvas when removed", async () => {
    renderPreview.mockImplementation((_file, canvas) => {
      canvas.width = 128;
      canvas.height = 168;
      return new Promise(() => {});
    });
    const { unmount } = render(<PdfThumbnail file={file} />);
    await showPreviews();
    await waitFor(() => expect(renderPreview).toHaveBeenCalledTimes(1));
    const [, canvas, signal] = renderPreview.mock.calls[0];
    expect(signal.aborted).toBe(false);
    unmount();
    expect(signal.aborted).toBe(true);
    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
  });

  it("shows a fallback without disabling the file's controls when previewing fails", async () => {
    renderPreview.mockRejectedValue(new Error("Cannot render this page"));
    render(
      <FileListItem
        file={file}
        name={file.name}
        size="1 KB"
        onRemove={vi.fn()}
      />,
    );
    await showPreviews();
    expect(
      await screen.findByRole("img", {
        name: "Preview unavailable for report.pdf",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Remove report.pdf" }),
    ).toBeEnabled();
  });

  it("skips password-protected PDFs and non-PDF files", async () => {
    const image = new File(["image"], "photo.png", { type: "image/png" });
    render(
      <>
        <PdfThumbnail file={file} isPasswordProtected />
        <PdfThumbnail file={image} />
      </>,
    );
    await showPreviews();
    expect(
      screen.getByRole("img", {
        name: "Password-protected document: report.pdf",
      }),
    ).toBeInTheDocument();
    expect(renderPreview).not.toHaveBeenCalled();
    expect(observers).toHaveLength(0);
  });
});
