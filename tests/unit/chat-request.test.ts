import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { requestPdfChat } from "@/lib/ai/chat-request";
import type { ChatProvider } from "@/lib/ai/chat-config";

const body = {
  provider: "gemini" as ChatProvider,
  model: "user-selected-model",
  apiKey: "test-key-for-request",
  context: "[report.pdf, page 1]\nRevenue was 42.",
  history: [],
  question: "What was the revenue?",
};

function busy(retryAfter?: string) {
  return Response.json(
    { error: "Gemini is temporarily busy. Please try again later." },
    {
      status: 503,
      headers: retryAfter ? { "Retry-After": retryAfter } : undefined,
    },
  );
}

describe("PDF chat request retries", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-16T12:00:00Z"));
    vi.spyOn(Math, "random").mockReturnValue(0);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("recovers from overload and returns the successful response stream untouched", async () => {
    const response = new Response("event: done\ndata: [DONE]\n\n", {
      headers: { "Content-Type": "text/event-stream" },
    });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(busy())
      .mockResolvedValueOnce(response);
    const statuses = vi.fn();
    const result = requestPdfChat(body, statuses, new AbortController().signal);

    await vi.advanceTimersByTimeAsync(1_999);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);

    expect(await result).toBe(response);
    expect(response.bodyUsed).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(fetchSpy.mock.calls[0][0]).toBe("/api/chat-with-pdf");
    expect(statuses).toHaveBeenCalled();
    expect(JSON.parse(String(fetchSpy.mock.calls[1][1]?.body))).toEqual(body);
  });

  it("stops after three overloaded attempts with the provider's final error", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => busy());
    const result = requestPdfChat(body, vi.fn(), new AbortController().signal);
    const rejected = expect(result).rejects.toThrow(
      "Gemini is temporarily busy. Please try again later.",
    );

    await vi.advanceTimersByTimeAsync(1_999);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(3_999);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);

    await rejected;
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([429, 401])("does not retry HTTP %s failures", async (status) => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        Response.json({ error: "Check your Gemini account." }, { status }),
      );

    await expect(
      requestPdfChat(body, vi.fn(), new AbortController().signal),
    ).rejects.toThrow("Check your Gemini account.");
    await vi.runAllTimersAsync();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("does not retry a network failure that may have reached the provider", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new TypeError("fetch failed"));

    await expect(
      requestPdfChat(body, vi.fn(), new AbortController().signal),
    ).rejects.toThrow();
    await vi.runAllTimersAsync();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("aborts a pending retry delay without sending another request", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(busy());
    const controller = new AbortController();
    const result = requestPdfChat(body, vi.fn(), controller.signal);
    const rejected = expect(result).rejects.toBeDefined();

    await vi.advanceTimersByTimeAsync(100);
    controller.abort();
    await rejected;
    await vi.runAllTimersAsync();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    ["seconds", "6", 6_000],
    ["HTTP date", "Mon, 16 Nov 2026 12:00:08 GMT", 8_000],
  ])("respects a Retry-After value in %s", async (_, retryAfter, delay) => {
    const success = new Response("stream");
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(busy(String(retryAfter)))
      .mockResolvedValueOnce(success);
    const result = requestPdfChat(body, vi.fn(), new AbortController().signal);

    await vi.advanceTimersByTimeAsync(Number(delay) - 1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await result).toBe(success);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("returns the overload error without waiting when Retry-After exceeds thirty seconds", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(busy("31"));

    await expect(
      requestPdfChat(body, vi.fn(), new AbortController().signal),
    ).rejects.toThrow("Gemini is temporarily busy. Please try again later.");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
