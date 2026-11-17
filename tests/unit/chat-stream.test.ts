import { describe, expect, it, vi } from "vitest";

import { readChatTextStream } from "@/lib/ai/chat-stream";
import { type ChatProvider } from "@/lib/ai/chat-config";

function frame(value: unknown) {
  return `data: ${typeof value === "string" ? value : JSON.stringify(value)}\n\n`;
}

function response(
  chunks: string[],
  closed = true,
  contentType = "text/event-stream; charset=utf-8",
) {
  const cancel = vi.fn();
  const encoder = new TextEncoder();
  const stream = new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        if (closed) controller.close();
      },
      cancel,
    }),
    { headers: { "Content-Type": contentType } },
  );
  return { stream, cancel };
}

describe("multi-provider PDF chat streams", () => {
  it.each(["openai", "compatible"] as const)(
    "reads %s text across chunks, ignores extra choices and reasoning, and accepts DONE",
    async (provider) => {
      const chunks: string[] = [];
      const payload =
        frame({ choices: [{ index: 0, delta: { role: "assistant" } }] }) +
        frame({
          choices: [
            { index: 1, delta: { content: "Ignore me" } },
            {
              index: 0,
              delta: {
                content: "Hello",
                reasoning_content: "Private reasoning",
              },
            },
          ],
        }) +
        frame({ choices: [{ index: 0, delta: { content: " world" } }] }) +
        frame("[DONE]");
      const { stream, cancel } = response(
        [payload.slice(0, 15), payload.slice(15, 109), payload.slice(109)],
        false,
      );
      expect(
        await readChatTextStream(
          stream,
          (text) => chunks.push(text),
          undefined,
          provider,
        ),
      ).toBe("Hello world");
      expect(chunks).toEqual(["Hello", " world"]);
      expect(cancel).toHaveBeenCalledOnce();
      expect(stream.body?.locked).toBe(false);
    },
  );

  it("accepts an OpenAI-compatible stream ending after a stop finish reason", async () => {
    const { stream } = response([
      frame({
        choices: [{ delta: { content: "Answer" }, finish_reason: null }],
      }),
      frame({ choices: [{ delta: {}, finish_reason: "stop" }] }),
    ]);
    expect(
      await readChatTextStream(stream, () => {}, undefined, "compatible"),
    ).toBe("Answer");
  });

  it.each(["length", "content_filter", "tool_calls"])(
    "retains partial OpenAI text but rejects finish reason %s",
    async (reason) => {
      const chunks: string[] = [];
      const { stream } = response([
        frame({
          choices: [{ delta: { content: "Partial" }, finish_reason: null }],
        }),
        frame({ choices: [{ delta: {}, finish_reason: reason }] }),
        frame("[DONE]"),
      ]);
      await expect(
        readChatTextStream(
          stream,
          (text) => chunks.push(text),
          undefined,
          "openai",
        ),
      ).rejects.toThrow(/before completing/);
      expect(chunks).toEqual(["Partial"]);
    },
  );

  it("reads Anthropic text blocks and ignores thinking, tools, and ping events", async () => {
    const chunks: string[] = [];
    const { stream } = response([
      frame({ type: "message_start", message: { content: [] } }),
      frame({ type: "ping" }),
      frame({
        type: "content_block_start",
        content_block: { type: "text", text: "Hello" },
      }),
      frame({
        type: "content_block_delta",
        delta: { type: "thinking_delta", thinking: "Private reasoning" },
      }),
      frame({
        type: "content_block_delta",
        delta: { type: "input_json_delta", partial_json: "{}" },
      }),
      frame({
        type: "content_block_delta",
        delta: { type: "text_delta", text: " world" },
      }),
      frame({ type: "message_delta", delta: { stop_reason: "end_turn" } }),
      frame({ type: "message_stop" }),
    ]);
    expect(
      await readChatTextStream(
        stream,
        (text) => chunks.push(text),
        undefined,
        "anthropic",
      ),
    ).toBe("Hello world");
    expect(chunks).toEqual(["Hello", " world"]);
  });

  it("does not mark an Anthropic token limit as a complete answer", async () => {
    const chunks: string[] = [];
    const { stream } = response([
      frame({
        type: "content_block_delta",
        delta: { type: "text_delta", text: "Partial" },
      }),
      frame({ type: "message_delta", delta: { stop_reason: "max_tokens" } }),
      frame({ type: "message_stop" }),
    ]);
    await expect(
      readChatTextStream(
        stream,
        (text) => chunks.push(text),
        undefined,
        "anthropic",
      ),
    ).rejects.toThrow(/before completing/);
    expect(chunks).toEqual(["Partial"]);
  });

  it.each(["gemini", "anthropic", "openai", "compatible"] as const)(
    "surfaces %s stream errors and cancels the upstream reader",
    async (provider) => {
      const { stream, cancel } = response(
        [frame({ type: "error", error: { message: "Model access denied" } })],
        false,
      );
      await expect(
        readChatTextStream(stream, () => {}, undefined, provider),
      ).rejects.toThrow("Model access denied");
      expect(cancel).toHaveBeenCalledOnce();
      expect(stream.body?.locked).toBe(false);
    },
  );

  it.each(["gemini", "anthropic", "openai", "compatible"] as const)(
    "preserves abort reasons before %s emits text",
    async (provider) => {
      const { stream, cancel } = response([], false);
      const controller = new AbortController();
      const result = readChatTextStream(
        stream,
        () => {},
        controller.signal,
        provider,
      );
      const rejected = expect(result).rejects.toMatchObject({
        name: "TimeoutError",
      });
      controller.abort(new DOMException("Timed out", "TimeoutError"));
      await rejected;
      expect(cancel).toHaveBeenCalledOnce();
      expect(stream.body?.locked).toBe(false);
    },
  );

  it("does not deliver buffered OpenAI text after Stop", async () => {
    const { stream } = response([
      frame({ choices: [{ delta: { content: "First" } }] }) +
        frame({ choices: [{ delta: { content: "Late" } }] }) +
        frame("[DONE]"),
    ]);
    const controller = new AbortController();
    const chunks: string[] = [];
    await expect(
      readChatTextStream(
        stream,
        (text) => {
          chunks.push(text);
          controller.abort();
        },
        controller.signal,
        "compatible",
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(chunks).toEqual(["First"]);
  });

  it.each([
    [
      "gemini",
      frame({
        event_type: "step.delta",
        delta: { type: "text", text: "Partial" },
      }),
    ],
    [
      "anthropic",
      frame({
        type: "content_block_delta",
        delta: { type: "text_delta", text: "Partial" },
      }),
    ],
    ["openai", frame({ choices: [{ delta: { content: "Partial" } }] })],
  ] as Array<[ChatProvider, string]>)(
    "rejects a truncated %s stream",
    async (provider, partial) => {
      const { stream } = response([partial]);
      await expect(
        readChatTextStream(stream, () => {}, undefined, provider),
      ).rejects.toThrow(/interrupted/);
    },
  );

  it("requires the Gemini completion event even when DONE arrives", async () => {
    const { stream } = response([
      frame({
        event_type: "step.delta",
        delta: { type: "text", text: "Partial" },
      }),
      frame("[DONE]"),
    ]);
    await expect(readChatTextStream(stream, () => {})).rejects.toThrow(
      /interrupted/,
    );
  });

  it.each(["not JSON", "null", "[]"])(
    "rejects malformed event data %s",
    async (data) => {
      const { stream } = response([frame(data)]);
      await expect(
        readChatTextStream(stream, () => {}, undefined, "compatible"),
      ).rejects.toThrow(/unreadable/);
    },
  );

  it("rejects an empty completed stream", async () => {
    const { stream } = response([frame("[DONE]")]);
    await expect(
      readChatTextStream(stream, () => {}, undefined, "openai"),
    ).rejects.toThrow(/no answer/);
  });

  it("rejects non-SSE responses and releases them without reading their body", async () => {
    const { stream, cancel } = response(
      ["<html>Sign in</html>"],
      false,
      "text/html",
    );
    const onText = vi.fn();
    await expect(
      readChatTextStream(stream, onText, undefined, "compatible"),
    ).rejects.toThrow(/supported event stream/);
    expect(cancel).toHaveBeenCalledOnce();
    expect(onText).not.toHaveBeenCalled();
    expect(stream.body?.locked).toBe(false);
  });

  it("limits individual response events before parsing them", async () => {
    const { stream, cancel } = response(
      ["data: " + "x".repeat(1024 * 1024 + 1)],
      false,
    );
    await expect(
      readChatTextStream(stream, () => {}, undefined, "compatible"),
    ).rejects.toThrow(/oversized/);
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("limits total response bytes even when no text is emitted", async () => {
    const { stream, cancel } = response(
      [":" + "x".repeat(4 * 1024 * 1024)],
      false,
    );
    await expect(
      readChatTextStream(stream, () => {}, undefined, "compatible"),
    ).rejects.toThrow(/more response data/);
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("limits accumulated answer text before emitting an excessive chunk", async () => {
    const onText = vi.fn();
    const { stream, cancel } = response(
      [frame({ choices: [{ delta: { content: "x".repeat(250_001) } }] })],
      false,
    );
    await expect(
      readChatTextStream(stream, onText, undefined, "compatible"),
    ).rejects.toThrow(/supported length/);
    expect(onText).not.toHaveBeenCalled();
    expect(cancel).toHaveBeenCalledOnce();
  });
});
