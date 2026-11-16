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
});
