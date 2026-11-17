import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export class PublicEndpointError extends Error {}

const endpointMessage =
  "Enter a public HTTPS API URL without credentials, a query, or a fragment.";

/** A custom relay must never connect to a local, reserved, or transition address. */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const [a, b, c] = address.split(".").map(Number);
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 0 && (c === 0 || c === 2)) ||
      (a === 192 && b === 88 && c === 99) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) ||
      (a === 203 && b === 0 && c === 113)
    );
  }
  if (family !== 6) return false;
  // Global unicast only: exclude mapped IPv4, NAT64, local/scoped addresses,
  // transition networks, protocol assignments, and documentation networks.
  const groups = address.toLowerCase().split(":");
  const first = Number.parseInt(groups[0], 16);
  const second = Number.parseInt(groups[1] || "0", 16);
  return (
    first >= 0x2000 &&
    first <= 0x3fff &&
    !(first === 0x2001 && second < 0x200) &&
    !(first === 0x2001 && second === 0xdb8) &&
    first !== 0x2002 &&
    !(first === 0x3fff && second < 0x1000)
  );
}

export function publicChatEndpoint(baseUrl: string): URL {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new PublicEndpointError(endpointMessage);
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.href.includes("?") ||
    url.href.includes("#") ||
    !hostname ||
    hostname === "localhost" ||
    /\.(localhost|local|internal|home\.arpa)\.?$/.test(hostname) ||
    (isIP(hostname) ? !isPublicAddress(hostname) : !hostname.includes("."))
  )
    throw new PublicEndpointError(endpointMessage);
  const path = url.pathname.replace(/\/+$/, "");
  url.pathname = path.endsWith("/chat/completions")
    ? path
    : `${path}/chat/completions`;
  return url;
}

export async function resolvePublicAddress(url: URL, signal: AbortSignal) {
  signal.throwIfAborted();
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const family = isIP(hostname);
  const addresses = family
    ? [{ address: hostname, family }]
    : await new Promise<{ address: string; family: number }[]>(
        (resolve, reject) => {
          const onAbort = () => reject(signal.reason);
          signal.addEventListener("abort", onAbort, { once: true });
          lookup(hostname, { all: true, verbatim: true }).then(
            (result) => {
              signal.removeEventListener("abort", onAbort);
              resolve(result);
            },
            (error: unknown) => {
              signal.removeEventListener("abort", onAbort);
              reject(error);
            },
          );
        },
      );
  signal.throwIfAborted();
  // Reject mixed public/private answers too. The transport pins one checked IP.
  if (
    !addresses.length ||
    addresses.some(({ address }) => !isPublicAddress(address))
  ) {
    throw new PublicEndpointError(
      "The custom API URL must resolve only to public internet addresses.",
    );
  }
  return addresses[0];
}
