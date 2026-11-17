import { describe, expect, it } from "vitest";

import { readGeminiTextStream } from "@/lib/ai/gemini-stream";

function chunkedResponse(chunks: string[]) {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    }),
    { headers: { "Content-Type": "text/event-stream" } },
  );
}

describe("Gemini event stream", () => {
  it("assembles text across network chunk boundaries", async () => {
    const chunks: string[] = [];
    const response = chunkedResponse([
      'event: step.delta\r\ndata: {"event_type":"step.delta","delta":{"type":"text","text":"Hello"}}\r',
      '\n\r\nevent: step.delta\ndata: {"event_type":"step.delta","delta":{"type":"text","text":" world"}}\n\n',
      'event: interaction.completed\ndata: {"event_type":"interaction.completed","interaction":{"status":"completed"}}\n\n',
      "event: done\ndata: [DONE]\n\n",
    ]);
    expect(
      await readGeminiTextStream(response, (text) => chunks.push(text)),
    ).toBe("Hello world");
    expect(chunks).toEqual(["Hello", " world"]);
  });

  it("surfaces an interrupted interaction", async () => {
    const response = chunkedResponse([
      'event: interaction.failed\ndata: {"event_type":"interaction.failed","error":{"message":"Model unavailable"}}\n\n',
    ]);
    await expect(readGeminiTextStream(response, () => {})).rejects.toThrow(
      "Model unavailable",
    );
  });

  it("rejects a truncated answer instead of treating it as complete", async () => {
    const response = chunkedResponse([
      'event: step.delta\ndata: {"event_type":"step.delta","delta":{"type":"text","text":"Partial"}}\n\n',
    ]);
    await expect(readGeminiTextStream(response, () => {})).rejects.toThrow(
      /interrupted/,
    );
  });

  it("cancels a pending reader when generation is stopped before any text arrives", async () => {
    let cancelled = false;
    const response = new Response(
      new ReadableStream({
        cancel() {
          cancelled = true;
        },
      }),
      { headers: { "Content-Type": "text/event-stream" } },
    );
    const controller = new AbortController();
    const pending = readGeminiTextStream(response, () => {}, controller.signal);
    const stopped = expect(pending).rejects.toMatchObject({
      name: "AbortError",
    });
    controller.abort();
    await stopped;
    expect(cancelled).toBe(true);
    expect(response.body?.locked).toBe(false);
  });

  it("does not deliver buffered text after Stop, even in the same network chunk", async () => {
    const response = chunkedResponse([
      'data: {"event_type":"step.delta","delta":{"type":"text","text":"First"}}\n\ndata: {"event_type":"step.delta","delta":{"type":"text","text":"Late"}}\n\n',
    ]);
    const chunks: string[] = [];
    const controller = new AbortController();
    await expect(
      readGeminiTextStream(
        response,
        (text) => {
          chunks.push(text);
          controller.abort();
        },
        controller.signal,
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(chunks).toEqual(["First"]);
  });

  it("preserves timeout reasons while releasing an unfinished stream", async () => {
    const controller = new AbortController();
    const response = new Response(new ReadableStream(), {
      headers: { "Content-Type": "text/event-stream" },
    });
    const pending = readGeminiTextStream(response, () => {}, controller.signal);
    const timedOut = expect(pending).rejects.toMatchObject({
      name: "TimeoutError",
    });
    controller.abort(new DOMException("Timed out", "TimeoutError"));
    await timedOut;
    expect(response.body?.locked).toBe(false);
  });
});
