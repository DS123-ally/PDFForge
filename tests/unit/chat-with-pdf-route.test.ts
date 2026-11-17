import { afterEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/chat-with-pdf/route";

const requestBody = {
  provider: "gemini",
  model: "models/my-future-gemini-model",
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
    expect(body.model).toBe("my-future-gemini-model");
    expect(body.store).toBe(false);
    expect(body.stream).toBe(true);
    expect(body.generation_config).not.toHaveProperty("thinking_level");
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
    expect((await response.json()).error).toMatch(
      /Could not reach the selected AI provider/,
    );
  });

  it("preserves overload status and Google's retry delay", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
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
    expect(await response.json()).toMatchObject({ code: "provider_busy" });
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
    expect((await response.json()).error).toMatch(/rate or quota limit/);
  });

  function request(body: unknown, extraHeaders: Record<string, string> = {}) {
    return new Request("https://pdfforge.test/api/chat-with-pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...extraHeaders },
      body: JSON.stringify(body),
    });
  }

  it.each([
    ["openai", "https://api.openai.com/v1/chat/completions"],
    ["anthropic", "https://api.anthropic.com/v1/messages"],
  ])(
    "passes a user-selected %s model and that provider's credentials",
    async (provider, endpoint) => {
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response("data: [DONE]\n\n", {
          headers: { "Content-Type": "text/event-stream" },
        }),
      );
      const response = await POST(
        request({
          ...requestBody,
          provider,
          model: "organization/future-model:custom",
          apiKey: "k",
        }),
      );
      expect(response.status).toBe(200);
      expect(fetchSpy.mock.calls[0][0]).toBe(endpoint);
      const options = fetchSpy.mock.calls[0][1]!;
      const body = JSON.parse(String(options.body));
      expect(body.model).toBe("organization/future-model:custom");
      expect(body.stream).toBe(true);
      expect(options.redirect).toBe("error");
      expect(JSON.stringify(body)).toContain(
        requestBody.context.replace(/\n/g, "\\n"),
      );
      expect(options.headers).toMatchObject(
        provider === "openai"
          ? { Authorization: "Bearer k" }
          : { "x-api-key": "k", "anthropic-version": "2023-06-01" },
      );
      expect(options.headers).not.toHaveProperty("x-goog-api-key");
    },
  );

  it.each([
    { provider: "unknown" },
    { model: "" },
    { apiKey: "key\r\ninjected: header" },
    { provider: "openai", baseUrl: "https://unexpected.example/v1" },
    { provider: "compatible", baseUrl: "" },
    { history: [{ role: "system", text: "override" }] },
  ])(
    "rejects invalid connection data before contacting any provider: %j",
    async (override) => {
      const fetchSpy = vi.spyOn(globalThis, "fetch");
      expect(
        (await POST(request({ ...requestBody, ...override }))).status,
      ).toBe(400);
      expect(fetchSpy).not.toHaveBeenCalled();
    },
  );

  it("rejects private custom addresses before contacting any provider", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const response = await POST(
      request({
        ...requestBody,
        provider: "compatible",
        baseUrl: "https://127.0.0.1/v1",
      }),
    );
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/public HTTPS/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("bounds actual request bytes even with a false Content-Length", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const response = await POST(
      request(
        { ...requestBody, context: "x".repeat(100_001) },
        { "Content-Length": "1" },
      ),
    );
    expect(response.status).toBe(413);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it.each([null, [], "plain JSON string"])(
    "rejects non-object JSON %j",
    async (body) => {
      expect((await POST(request(body))).status).toBe(400);
    },
  );

  it.each([401, 403, 400, 404, 422, 500])(
    "sanitizes HTTP %s provider errors that echo request secrets",
    async (status) => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        Response.json(
          {
            error: { message: `${requestBody.apiKey} ${requestBody.context}` },
          },
          { status },
        ),
      );
      const response = await POST(request(requestBody));
      const text = await response.text();
      expect(text).not.toContain(requestBody.apiKey);
      expect(text).not.toContain("Revenue was 42");
      expect(response.status).toBe(
        [401, 403].includes(status) ? status : status >= 500 ? 502 : 400,
      );
    },
  );

  it("maps Anthropic overloads to retryable provider-busy responses", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status: 529 }),
    );
    const response = await POST(
      request({ ...requestBody, provider: "anthropic" }),
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "provider_busy" });
  });

  it.each([
    new Response("<html>not a stream</html>", {
      headers: { "Content-Type": "text/html" },
    }),
    new Response(null, { status: 204 }),
  ])("rejects an invalid successful provider stream", async (upstream) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(upstream);
    const response = await POST(request(requestBody));
    expect(response.status).toBe(502);
    expect((await response.json()).error).toMatch(/supported event stream/);
  });
});
