import { lookup } from "node:dns/promises";
import type { LookupAddress } from "node:dns";
import { EventEmitter } from "node:events";
import type { ClientRequest, IncomingMessage } from "node:http";
import { request as httpsRequest, type RequestOptions } from "node:https";
import { PassThrough } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  requestProviderChat,
  type ProviderChatRequest,
} from "@/lib/ai/provider-server";

vi.mock("node:dns/promises", () => {
  const lookup = vi.fn();
  return { lookup, default: { lookup } };
});
vi.mock("node:https", () => {
  const request = vi.fn();
  return { request, default: { request } };
});

const input: ProviderChatRequest = {
  provider: "compatible",
  model: "vendor/arbitrary-model-id",
  apiKey: "user-key",
  baseUrl: "https://api.example.com/v1",
  context: "[report.pdf, page 1]\nRevenue: 42.",
  history: [],
  question: "What is the revenue?",
};

function mockHttps(
  status = 200,
  headers: Record<string, string> = { "content-type": "text/event-stream" },
) {
  const upstream = Object.assign(new PassThrough(), {
    statusCode: status,
    headers,
  });
  const request = Object.assign(new EventEmitter(), { end: vi.fn() });
  vi.mocked(httpsRequest).mockImplementation((...args: unknown[]) => {
    const callback = args[2] as (response: IncomingMessage) => void;
    request.end.mockImplementation(() => {
      queueMicrotask(() => {
        callback(upstream as unknown as IncomingMessage);
        if (!upstream.destroyed)
          upstream.end('data: {"choices":[{"delta":{"content":"42"}}]}\n\n');
      });
    });
    return request as unknown as ClientRequest;
  });
  return { upstream, request };
}

const lookupMock = vi.mocked(
  lookup as (
    hostname: string,
    options: { all: true; verbatim?: boolean },
  ) => Promise<LookupAddress[]>,
);

describe("custom AI provider transport", () => {
  afterEach(() => vi.resetAllMocks());

  it("pins the validated DNS result and streams without fetch or provider-specific options", async () => {
    lookupMock.mockResolvedValue([{ address: "1.1.1.1", family: 4 }]);
    const { request } = mockHttps();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const response = await requestProviderChat(
      input,
      new AbortController().signal,
    );
    expect(await response.text()).toContain('"content":"42"');
    const [url, options] = vi.mocked(httpsRequest).mock.calls[0] as unknown as [
      URL,
      RequestOptions,
    ];
    expect(url.href).toBe("https://api.example.com/v1/chat/completions");
    expect(options.agent).toBe(false);
    expect(options.family).toBe(4);
    const callback = vi.fn();
    options.lookup!("api.example.com", {}, callback);
    expect(callback).toHaveBeenCalledWith(null, "1.1.1.1", 4);
    options.lookup!("api.example.com", { all: true }, callback);
    expect(callback).toHaveBeenLastCalledWith(null, [
      { address: "1.1.1.1", family: 4 },
    ]);
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
    const body = JSON.parse(request.end.mock.calls[0][0]);
    expect(body).toMatchObject({ model: input.model, stream: true });
    expect(body).not.toHaveProperty("store");
    expect(options.headers).toMatchObject({
      Authorization: `Bearer ${input.apiKey}`,
    });
    fetchSpy.mockRestore();
  });

  it("never makes an HTTPS request for a private DNS answer", async () => {
    lookupMock.mockResolvedValue([{ address: "169.254.169.254", family: 4 }]);
    await expect(
      requestProviderChat(input, new AbortController().signal),
    ).rejects.toThrow(/only to public/);
    expect(httpsRequest).not.toHaveBeenCalled();
  });

  it("does not follow a redirect or send the key to its Location", async () => {
    lookupMock.mockResolvedValue([{ address: "1.1.1.1", family: 4 }]);
    const { upstream } = mockHttps(307, {
      location: "https://127.0.0.1/secret",
    });
    await expect(
      requestProviderChat(input, new AbortController().signal),
    ).rejects.toThrow(/redirected/);
    expect(upstream.destroyed).toBe(true);
    expect(httpsRequest).toHaveBeenCalledTimes(1);
  });

  it.each([204, 205])(
    "handles bodyless status %s without throwing out of the callback",
    async (status) => {
      lookupMock.mockResolvedValue([{ address: "1.1.1.1", family: 4 }]);
      const { upstream } = mockHttps(status);
      const response = await requestProviderChat(
        input,
        new AbortController().signal,
      );
      expect(response.status).toBe(status);
      expect(response.body).toBe(null);
      expect(upstream.destroyed).toBe(true);
    },
  );

  it("rejects malformed upstream headers inside the callback", async () => {
    lookupMock.mockResolvedValue([{ address: "1.1.1.1", family: 4 }]);
    const { upstream } = mockHttps(200, { "content-type": "bad\r\nheader" });
    await expect(
      requestProviderChat(input, new AbortController().signal),
    ).rejects.toThrow();
    expect(upstream.destroyed).toBe(true);
  });
});
