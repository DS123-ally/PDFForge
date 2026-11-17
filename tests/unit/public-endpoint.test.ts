import { lookup } from "node:dns/promises";
import type { LookupAddress } from "node:dns";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  isPublicAddress,
  publicChatEndpoint,
  resolvePublicAddress,
} from "@/lib/ai/public-endpoint";

vi.mock("node:dns/promises", () => {
  const lookup = vi.fn();
  return { lookup, default: { lookup } };
});

const lookupMock = vi.mocked(
  lookup as (
    hostname: string,
    options: { all: true; verbatim?: boolean },
  ) => Promise<LookupAddress[]>,
);

describe("public custom AI endpoints", () => {
  afterEach(() => vi.resetAllMocks());

  it.each([
    "0.0.0.0",
    "10.1.2.3",
    "100.64.0.1",
    "127.0.0.1",
    "169.254.169.254",
    "172.16.0.1",
    "172.31.255.255",
    "192.0.0.1",
    "192.0.2.1",
    "192.168.1.1",
    "192.88.99.1",
    "198.18.0.1",
    "198.19.255.255",
    "198.51.100.1",
    "203.0.113.1",
    "224.0.0.1",
    "255.255.255.255",
    "::",
    "::1",
    "fc00::1",
    "fd00::1",
    "fe80::1",
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "64:ff9b::7f00:1",
    "2001::1",
    "2001:db8::1",
    "2002:7f00:1::1",
    "3fff::1",
    "not-an-ip",
  ])("rejects non-public address %s", (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  it.each([
    "1.1.1.1",
    "8.8.8.8",
    "93.184.216.34",
    "172.32.0.1",
    "2606:4700:4700::1111",
    "2001:4860:4860::8888",
  ])("allows public address %s", (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });

  it.each([
    "http://api.example.com/v1",
    "https://user:secret@api.example.com/v1",
    "https://api.example.com/v1?key=secret",
    "https://api.example.com/v1#fragment",
    "https://api.example.com/v1?",
    "https://api.example.com/v1#",
    "https://localhost/v1",
    "https://service.local/v1",
    "https://service.internal/v1",
    "https://127.0.0.1/v1",
    "https://0x7f000001/v1",
    "https://2130706433/v1",
    "https://[::1]/v1",
    "https://[::ffff:127.0.0.1]/v1",
  ])("rejects unsafe endpoint %s before DNS", (url) => {
    expect(() => publicChatEndpoint(url)).toThrow();
    expect(lookup).not.toHaveBeenCalled();
  });

  it("appends chat completions once and preserves a provider API prefix", () => {
    expect(publicChatEndpoint("https://api.example.com/openai/v1/").href).toBe(
      "https://api.example.com/openai/v1/chat/completions",
    );
    expect(
      publicChatEndpoint("https://api.example.com/v1/chat/completions/").href,
    ).toBe("https://api.example.com/v1/chat/completions");
  });

  it("rejects DNS containing any private address", async () => {
    lookupMock.mockResolvedValue([
      { address: "1.1.1.1", family: 4 },
      { address: "10.0.0.1", family: 4 },
    ]);
    await expect(
      resolvePublicAddress(
        publicChatEndpoint("https://api.example.com/v1"),
        new AbortController().signal,
      ),
    ).rejects.toThrow(/only to public/);
  });

  it("returns the vetted address from a single DNS lookup", async () => {
    lookupMock.mockResolvedValue([{ address: "1.1.1.1", family: 4 }]);
    await expect(
      resolvePublicAddress(
        publicChatEndpoint("https://api.example.com/v1"),
        new AbortController().signal,
      ),
    ).resolves.toEqual({ address: "1.1.1.1", family: 4 });
    expect(lookup).toHaveBeenCalledExactlyOnceWith("api.example.com", {
      all: true,
      verbatim: true,
    });
  });

  it("cancels while DNS is pending", async () => {
    lookupMock.mockReturnValue(new Promise(() => {}));
    const controller = new AbortController();
    const pending = resolvePublicAddress(
      publicChatEndpoint("https://api.example.com/v1"),
      controller.signal,
    );
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  });
});
