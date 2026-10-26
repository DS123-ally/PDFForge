import { createServer, request } from "node:http";
import type { AddressInfo, Socket } from "node:net";

// A separate origin per test avoids relying on browser offline emulation to
// affect service-worker fetches. Once sealed, no request reaches the app host.
export async function createNetworkGate() {
  const upstream = new URL(
    process.env.PLAYWRIGHT_BASE_URL ??
      `http://127.0.0.1:${process.env.PLAYWRIGHT_PORT ?? 3100}`,
  );
  const sockets = new Set<Socket>();
  let sealed = false;
  const server = createServer((incoming, outgoing) => {
    if (sealed) {
      outgoing.destroy();
      return;
    }
    const target = new URL(incoming.url ?? "/", upstream);
    if (target.origin !== upstream.origin) {
      outgoing.destroy();
      return;
    }
    const forwarded = request(
      target,
      {
        method: incoming.method,
        headers: { ...incoming.headers, host: upstream.host },
      },
      (response) => {
        outgoing.writeHead(response.statusCode ?? 502, response.headers);
        response.pipe(outgoing);
      },
    );
    forwarded.on("error", () => outgoing.destroy());
    outgoing.on("close", () => forwarded.destroy());
    incoming.pipe(forwarded);
  });
  server.on("connection", (socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    seal() {
      sealed = true;
      sockets.forEach((socket) => socket.destroy());
    },
    open() {
      sealed = false;
    },
    async close() {
      sockets.forEach((socket) => socket.destroy());
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
