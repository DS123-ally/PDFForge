import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChatWithPdf } from "@/components/tools/chat-with-pdf";
import { requestPdfChat } from "@/lib/ai/chat-request";

vi.mock("@/lib/pdf/extract-text", () => ({
  extractTextFromPdf: vi.fn(
    async () => "Page 1\nIntroduction\n\nPage 3\nRevenue was 42.",
  ),
}));
vi.mock("@/lib/ai/chat-request", () => ({ requestPdfChat: vi.fn() }));
vi.mock("@/components/ui/modal", () => ({
  Modal: ({
    open,
    title,
    children,
    onClose,
  }: {
    open: boolean;
    title: string;
    children: React.ReactNode;
    onClose: () => void;
  }) =>
    open ? (
      <section role="dialog" aria-label={title}>
        <button onClick={onClose}>Close dialog</button>
        {children}
      </section>
    ) : null,
}));
vi.mock("@/components/pdf/pdf-viewer", () => ({
  PdfViewer: ({ file, initialPage }: { file: File; initialPage: number }) => (
    <p data-testid="source-preview">
      {file.name}: page {initialPage}, {file.size} bytes
    </p>
  ),
}));

function streamAnswer(text: string, complete = true) {
  const cancel = vi.fn();
  const response = new Response(
    new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder();
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ event_type: "step.delta", delta: { type: "text", text } })}\n\n`,
          ),
        );
        if (complete) {
          controller.enqueue(
            encoder.encode(
              'data: {"event_type":"interaction.completed","interaction":{"status":"completed"}}\n\n',
            ),
          );
          controller.close();
        }
      },
      cancel,
    }),
  );
  return { response, cancel };
}

describe("PDF chat answer controls", () => {
  const request = vi.mocked(requestPdfChat);
  const writeText = vi.fn();
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: vi.fn(),
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    writeText.mockReset().mockResolvedValue(undefined);
    request
      .mockReset()
      .mockImplementation(
        async () =>
          streamAnswer("Revenue was 42. [report.pdf, page 3]").response,
      );
  });
  afterEach(() => vi.restoreAllMocks());

  async function setup(
    files = [new File(["pdf"], "report.pdf", { type: "application/pdf" })],
  ) {
    const result = render(<ChatWithPdf />);
    fireEvent.change(screen.getByLabelText("Gemini API key"), {
      target: { value: "fake-key-for-tests" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Key" }));
    fireEvent.change(result.container.querySelector("input[type=file]")!, {
      target: { files },
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Upload PDFs" })).toBeEnabled(),
    );
    expect(
      screen.getByText(
        `${files.length} PDF${files.length === 1 ? "" : "s"} ready`,
      ),
    ).toBeInTheDocument();
    return result;
  }
  function ask(prompt = "What was the revenue?") {
    fireEvent.change(screen.getByRole("textbox", { name: "Ask a question" }), {
      target: { value: prompt },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send question" }));
  }

  it("copies the answer as plain text and opens the exact cited page", async () => {
    await setup();
    ask();
    fireEvent.click(await screen.findByRole("button", { name: "Copy answer" }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        "Revenue was 42. [report.pdf, page 3]",
      ),
    );
    expect(await screen.findByText("Answer copied.")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Open report.pdf, page 3" }),
    );
    expect(screen.getByTestId("source-preview")).toHaveTextContent(
      "report.pdf: page 3, 3 bytes",
    );
  });

  it("retains partial text after Stop and allows a new question without stale updates", async () => {
    const partial = streamAnswer("A partial answer", false);
    request.mockResolvedValueOnce(partial.response);
    await setup();
    ask();
    await screen.findByText("A partial answer");
    fireEvent.click(screen.getByRole("button", { name: "Stop generating" }));
    expect(
      await screen.findByText("Stopped · partial answer"),
    ).toBeInTheDocument();
    expect(partial.cancel).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Copy answer" }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith("A partial answer"),
    );
    ask("Summarize it instead");
    await screen.findByRole("button", { name: "Open report.pdf, page 3" });
    expect(request).toHaveBeenCalledTimes(2);
    expect(screen.getByText("A partial answer")).toBeInTheDocument();
  });

  it("restores a question stopped before an answer arrives", async () => {
    request.mockImplementationOnce(
      (_body, _status, signal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason), {
            once: true,
          });
        }),
    );
    await setup();
    ask();
    fireEvent.click(
      await screen.findByRole("button", { name: "Stop generating" }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("textbox", { name: "Ask a question" }),
      ).toHaveValue("What was the revenue?"),
    );
    expect(screen.getByRole("button", { name: "Send question" })).toBeEnabled();
    expect(
      screen.queryByRole("button", { name: "Copy answer" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("explains clipboard denial without losing the answer", async () => {
    writeText.mockRejectedValueOnce(
      new DOMException("Denied", "NotAllowedError"),
    );
    await setup();
    ask();
    fireEvent.click(await screen.findByRole("button", { name: "Copy answer" }));
    expect(
      await screen.findByText(/Select the answer text and copy it/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Open report.pdf, page 3" }),
    ).toBeInTheDocument();
  });

  it("resolves duplicate filenames to the right uploaded File", async () => {
    request.mockResolvedValueOnce(
      streamAnswer("[report (2).pdf, page 3]").response,
    );
    await setup([
      new File(["first"], "report.pdf", { type: "application/pdf" }),
      new File(["second file"], "report.pdf", { type: "application/pdf" }),
    ]);
    ask();
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Open report (2).pdf, page 3",
      }),
    );
    expect(screen.getByTestId("source-preview")).toHaveTextContent(
      "report.pdf: page 3, 11 bytes",
    );
    const body = request.mock.calls[0][0];
    expect(body.context).toContain("[report (2).pdf, page 3]");
    expect(body.context).toContain("[report.pdf, page 3]");
  });
});
