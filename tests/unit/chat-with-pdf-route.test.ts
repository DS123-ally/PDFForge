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

  it("sends excerpts with the user's key and returns the answer without caching", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({
        status: "completed",
        steps: [
          { type: "thought", signature: "private" },
          {
            type: "model_output",
            content: [{ type: "text", text: "42 [report.pdf, page 2]" }],
          },
        ],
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
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      answer: "42 [report.pdf, page 2]",
    });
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
    expect(body.input).toContain(requestBody.context);
    expect(body.input).toContain(requestBody.question);
  });
});
