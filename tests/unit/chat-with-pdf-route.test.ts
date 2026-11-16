import { afterEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/chat-with-pdf/route";

const requestBody = {
  apiKey: "user-supplied-test-key",
  context: "[report.pdf, page 2]\nRevenue was 42.",
  history: [],
  question: "What was the revenue?",
};

describe("Chat with PDF API", () => {
  afterEach(() => vi.restoreAllMocks());

  it("rejects a cross-origin request without contacting Gemini", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const response = await POST(
      new Request("https://pdfforge.test/api/chat-with-pdf", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://other.test",
        },
        body: JSON.stringify(requestBody),
      }),
    );
    expect(response.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("streams Gemini's response without storing the interaction", async () => {
    const upstream =
      'event: step.delta\ndata: {"event_type":"step.delta","delta":{"type":"text","text":"42"}}\n\n';
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(upstream, {
        headers: { "Content-Type": "text/event-stream" },
      }),
    );
    const response = await POST(
      new Request("https://pdfforge.test/api/chat-with-pdf", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://pdfforge.test",
        },
        body: JSON.stringify(requestBody),
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(response.headers.get("Content-Type")).toContain("text/event-stream");
    expect(await response.text()).toBe(upstream);
    const [, options] = fetchSpy.mock.calls[0];
    expect(fetchSpy.mock.calls[0][0]).toBe(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
    );
    expect(options?.headers).toMatchObject({
      "Api-Revision": "2026-05-20",
      "x-goog-api-key": requestBody.apiKey,
    });
    const body = JSON.parse(String(options?.body));
    expect(body.model).toBe("gemini-3.8-flash");
    expect(body.store).toBe(false);
    expect(body.stream).toBe(true);
    expect(body.generation_config.thinking_level).toBe("low");
    expect(body.input).toContain(requestBody.context);
    expect(body.input).toContain(requestBody.question);
  });

  it("reports a network failure without calling it a timeout", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      new TypeError("fetch failed"),
    );
    const response = await POST(
      new Request("https://pdfforge.test/api/chat-with-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      }),
    );
    expect(response.status).toBe(502);
    expect((await response.json()).error).toMatch(/Could not reach Gemini/);
  });

  it("preserves overload status and Google's retry delay", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        Response.json(
          {
            error: {
              message: "gemini-3.8-flash is currently experiencing high demand",
            },
          },
          { status: 503, headers: { "Retry-After": "5" } },
        ),
      );
    const response = await POST(
      new Request("https://pdfforge.test/api/chat-with-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      }),
    );
    expect(response.status).toBe(503);
    expect(response.headers.get("Retry-After")).toBe("5");
    expect(await response.json()).toMatchObject({ code: "gemini_busy" });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("keeps quota errors separate from temporary overload", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json(
        { error: { message: "Daily quota exceeded" } },
        { status: 429 },
      ),
    );
    const response = await POST(
      new Request("https://pdfforge.test/api/chat-with-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      }),
    );
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "Daily quota exceeded" });
  });
});
