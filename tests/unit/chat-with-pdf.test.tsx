import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChatWithPdf } from "@/components/tools/chat-with-pdf";
import { requestPdfChat } from "@/lib/ai/chat-request";
import { CONNECTION_STORAGE, LEGACY_KEY_STORAGE } from "@/lib/ai/chat-config";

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
    { headers: { "Content-Type": "text/event-stream" } },
  );
  return { response, cancel };
}

describe("PDF chat answer controls", () => {
  const request = vi.mocked(requestPdfChat);
  const writeText = vi.fn();
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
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
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function setup(
    files = [new File(["pdf"], "report.pdf", { type: "application/pdf" })],
  ) {
    const result = render(<ChatWithPdf />);
    await screen.findByRole("button", { name: "Save connection" });
    fireEvent.change(screen.getByLabelText("Model ID"), {
      target: { value: "my-text-model" },
    });
    fireEvent.change(screen.getByLabelText("API key"), {
      target: { value: "fake-key-for-tests" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save connection" }));
    expect(screen.getByRole("button", { name: /Settings/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    fireEvent.change(result.container.querySelector("input[type=file]")!, {
      target: { files },
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Attach PDFs" })).toBeEnabled(),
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

  it("enables the attachment picker again after removing a PDF at the limit", async () => {
    render(<ChatWithPdf />);
    const picker = screen.getByLabelText("PDFs to upload");
    const attach = screen.getByRole("button", { name: "Attach PDFs" });
    const files = Array.from(
      { length: 10 },
      (_, index) =>
        new File(["pdf"], `report-${index}.pdf`, { type: "application/pdf" }),
    );
    fireEvent.change(picker, { target: { files } });
    await screen.findByText("10 PDFs ready");
    expect(attach).toBeDisabled();
    expect(picker).toBeDisabled();
    fireEvent.click(
      screen.getByRole("button", { name: "Remove report-0.pdf" }),
    );
    expect(attach).toBeEnabled();
    expect(picker).toBeEnabled();
    fireEvent.change(picker, { target: { files: files.slice(0, 2) } });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose up to 10 PDFs in total.",
    );
    expect(screen.getByText("9 PDFs ready")).toBeInTheDocument();
  });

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

  it("accepts arbitrary model IDs and clears the old key when switching providers", async () => {
    await setup();
    fireEvent.click(screen.getByRole("button", { name: /Settings/ }));
    fireEvent.change(screen.getByLabelText("Provider"), {
      target: { value: "openai" },
    });
    expect(screen.getByLabelText("API key")).toHaveValue("");
    expect(screen.getByLabelText("Model ID")).toHaveValue("");
    expect(
      screen.getByRole("textbox", { name: "Ask a question" }),
    ).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Model ID"), {
      target: { value: "organization/future-model-v9" },
    });
    fireEvent.change(screen.getByLabelText("API key"), {
      target: { value: "k" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save connection" }));
    request.mockResolvedValueOnce(
      new Response(
        'data: {"choices":[{"delta":{"content":"OpenAI answer"}}]}\n\ndata: [DONE]\n\n',
        { headers: { "Content-Type": "text/event-stream" } },
      ),
    );
    ask();
    await screen.findByText("OpenAI answer");
    expect(request.mock.calls[0][0]).toMatchObject({
      provider: "openai",
      model: "organization/future-model-v9",
      apiKey: "k",
    });
    expect(request.mock.calls[0][0]).not.toHaveProperty("baseUrl");
    expect(localStorage.getItem(CONNECTION_STORAGE)).toBeNull();
  });

  it("requires saving edits and forgets the key when a custom destination changes", async () => {
    await setup();
    fireEvent.click(screen.getByRole("button", { name: /Settings/ }));
    fireEvent.change(screen.getByLabelText("Model ID"), {
      target: { value: "replacement-model" },
    });
    expect(
      screen.getByRole("textbox", { name: "Ask a question" }),
    ).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Provider"), {
      target: { value: "compatible" },
    });
    fireEvent.change(screen.getByLabelText("API base URL"), {
      target: { value: "https://api.example.com/v1" },
    });
    fireEvent.change(screen.getByLabelText("Model ID"), {
      target: { value: "custom/model" },
    });
    fireEvent.change(screen.getByLabelText("API key"), {
      target: { value: "custom-key" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save connection" }));
    expect(
      screen.getByRole("textbox", { name: "Ask a question" }),
    ).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: /Settings/ }));
    fireEvent.change(screen.getByLabelText("API base URL"), {
      target: { value: "https://other.example.com/v1" },
    });
    expect(screen.getByLabelText("API key")).toHaveValue("");
    expect(
      screen.getByRole("textbox", { name: "Ask a question" }),
    ).toBeDisabled();
    expect(request).not.toHaveBeenCalled();
  });

  it("remembers the whole connection only with consent, then removes it", async () => {
    await setup();
    fireEvent.click(screen.getByRole("button", { name: /Settings/ }));
    fireEvent.click(
      screen.getByLabelText("Remember connection on this device"),
    );
    expect(JSON.parse(localStorage.getItem(CONNECTION_STORAGE)!)).toEqual({
      provider: "gemini",
      model: "my-text-model",
      apiKey: "fake-key-for-tests",
    });
    fireEvent.change(screen.getByLabelText("Provider"), {
      target: { value: "openai" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Remove key" }));
    expect(localStorage.getItem(CONNECTION_STORAGE)).toBeNull();
    expect(screen.getByLabelText("API key")).toHaveValue("");
  });

  it("restores a remembered provider and model together without activating a legacy Gemini key for another provider", async () => {
    localStorage.setItem(LEGACY_KEY_STORAGE, "legacy-gemini-key");
    const result = render(<ChatWithPdf />);
    await waitFor(() =>
      expect(screen.getByLabelText("API key")).toHaveValue("legacy-gemini-key"),
    );
    expect(screen.getByLabelText("Provider")).toHaveValue("gemini");
    expect(screen.getByLabelText("Model ID")).toHaveValue("");
    fireEvent.change(screen.getByLabelText("Provider"), {
      target: { value: "anthropic" },
    });
    expect(screen.getByLabelText("API key")).toHaveValue("");
    result.unmount();
    localStorage.setItem(
      CONNECTION_STORAGE,
      JSON.stringify({
        provider: "anthropic",
        model: "custom-claude-id",
        apiKey: "own-anthropic-key",
      }),
    );
    render(<ChatWithPdf />);
    const settings = await screen.findByRole("button", {
      name: /Anthropic.*Settings/,
    });
    expect(settings).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(settings);
    await waitFor(() =>
      expect(screen.getByLabelText("Provider")).toHaveValue("anthropic"),
    );
    expect(screen.getByLabelText("Model ID")).toHaveValue("custom-claude-id");
    expect(screen.getByLabelText("API key")).toHaveValue("own-anthropic-key");
    expect(screen.getByText("Ready", { exact: true })).toBeInTheDocument();
  });
});
