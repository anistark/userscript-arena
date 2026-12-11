import type { Server } from "node:http";
import DevServer from "@11ty/eleventy-dev-server";

/**
 * Eleventy's dev server always listens on every network interface and has no host option,
 * so pin the address it binds to: loopback for `just dev`, all interfaces for `just dev-host`.
 */
export function pinDevServerHost(host: string): void {
  const proto = DevServer.prototype as { _serverListen?: (port: number) => void };
  if (typeof proto._serverListen !== "function") {
    console.warn(
      "[dev] @11ty/eleventy-dev-server changed: cannot pin the host, it may listen on all interfaces",
    );
    return;
  }
  proto._serverListen = function (this: { server: Server }, port: number) {
    this.server.listen({ port, host });
  };
}

/** Whether nothing is listening on this port, checked on loopback and on all interfaces. */
async function isFree(port: number): Promise<boolean> {
  const { createServer } = await import("node:net");
  for (const host of ["127.0.0.1", "::"]) {
    const free = await new Promise<boolean>((resolve) => {
      const probe = createServer()
        .once("error", () => resolve(false))
        .once("listening", () => probe.close(() => resolve(true)));
      probe.listen({ port, host, exclusive: true });
    });
    if (!free) return false;
  }
  return true;
}

/**
 * The first free port among `start` and the `retries` ports after it. If they are all taken, throw:
 * `just dev` stops with a clear message instead of starting on a port you didn't expect.
 */
export async function findPort(start: number, retries = 5): Promise<number> {
  for (let port = start; port <= start + retries; port++) {
    if (await isFree(port)) {
      if (port !== start) console.log(`[dev] Port ${start} is in use, using ${port}`);
      return port;
    }
  }
  throw new Error(
    `[dev] Ports ${start} to ${start + retries} are all in use. Free one, or start on another port: PORT=9000 just dev`,
  );
}
