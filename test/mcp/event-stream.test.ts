/**
 * The standalone `GET /mcp` event stream over a real `Bun.serve` socket.
 *
 * `app.request` never touches a socket, so it cannot see two Bun behaviors
 * that broke Streamable HTTP clients:
 * - Bun holds back the blank line that ends the response headers until the
 *   first body byte. An idle event stream therefore never finishes its
 *   headers, and a client waiting on them hangs.
 * - Bun closes a request that sends nothing for `idleTimeout` seconds, which
 *   cuts the event stream before the SDK's first keep-alive.
 *
 * The server here runs with a 1-second idle timeout so the test can hold the
 * stream past it quickly.
 */

import { afterEach, describe, expect, test } from "bun:test";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { Logger } from "../../src/log.ts";
import { makeMcpFixture } from "./helpers.ts";

const cleanup: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  while (cleanup.length > 0) {
    const f = cleanup.pop();
    if (f !== undefined) await f();
  }
});

const ACCEPT = "application/json, text/event-stream";
const PROTOCOL = "2025-06-18";

async function serve(logger?: Logger): Promise<string> {
  const fx = await makeMcpFixture({ label: "mcp-sse", ...(logger !== undefined && { logger }) });
  cleanup.push(fx.stop);
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", idleTimeout: 1, fetch: fx.app.fetch });
  cleanup.push(() => server.stop(true));
  return `http://127.0.0.1:${server.port}/mcp`;
}

async function initialize(url: string): Promise<Record<string, string>> {
  const res = await fetch(url, {
    method: "POST",
    headers: { accept: ACCEPT, "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: PROTOCOL,
        capabilities: {},
        clientInfo: { name: "t", version: "0" },
      },
    }),
  });
  await res.text();
  const headers = {
    accept: ACCEPT,
    "content-type": "application/json",
    "mcp-session-id": res.headers.get("mcp-session-id") ?? "",
    "mcp-protocol-version": PROTOCOL,
  };
  const ack = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
  });
  await ack.text();
  return headers;
}

/** Resolve with `fallback` if `p` has not settled within `ms`. */
function within<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);
}

/** Reject with `what` if `p` has not settled within `ms`. */
function deadline<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`timed out: ${what}`)), ms)),
  ]);
}

/** Generous for a busy machine, and still well under a hanging GET's 10 s. */
const PROMPT_MS = 3000;

describe("GET /mcp event stream over a socket", () => {
  test("headers arrive at once and the stream outlives the idle timeout while tools/list answers", async () => {
    const url = await serve();
    const headers = await initialize(url);

    const get = await deadline(
      fetch(url, { headers: { ...headers, accept: "text/event-stream" } }),
      PROMPT_MS,
      "GET headers",
    );
    expect(get.status).toBe(200);
    expect(get.headers.get("content-type")).toContain("text/event-stream");
    const reader = get.body?.getReader();
    if (reader === undefined) throw new Error("GET has no body");
    cleanup.push(() => reader.cancel());
    const first = await deadline(reader.read(), PROMPT_MS, "first frame");
    expect(first.done).toBe(false);
    expect(new TextDecoder().decode(first.value)).toBe(": open\n\n");

    // Hold the stream past the server's 1 s idle timeout, which Bun enforces within about 2 s.
    await Bun.sleep(4000);

    const list = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
    });
    const body = (await list.json()) as { result: { tools: { name: string }[] } };
    expect(body.result.tools.map((t) => t.name)).toContain("read_file");

    // Still open: a read either yields a frame or is still pending, never `done`.
    const next = await within(reader.read(), 200, { done: false, value: undefined });
    expect(next.done).toBe(false);
  }, 15_000);

  test("DELETE closes the session and ends the stream without a close failure", async () => {
    const warnings: string[] = [];
    const logger: Logger = {
      trace: () => undefined,
      debug: () => undefined,
      info: () => undefined,
      warn: (msg, fields) => {
        warnings.push(`${msg} ${JSON.stringify(fields ?? {})}`);
      },
      error: (msg, fields) => {
        warnings.push(`${msg} ${JSON.stringify(fields ?? {})}`);
      },
    };
    // Make every `close()` fire `onclose`, as SDK 1.29.0 and earlier did.
    // Newer SDKs guard the second call, which would hide a close path that
    // re-enters itself.
    const proto = WebStandardStreamableHTTPServerTransport.prototype;
    const guarded = proto.close;
    proto.close = function (this: WebStandardStreamableHTTPServerTransport): Promise<void> {
      const closed = guarded.call(this);
      this.onclose?.();
      return closed;
    };
    cleanup.push(() => {
      proto.close = guarded;
    });

    const url = await serve(logger);
    const headers = await initialize(url);
    const get = await fetch(url, { headers: { ...headers, accept: "text/event-stream" } });
    const reader = get.body?.getReader();
    if (reader === undefined) throw new Error("GET has no body");
    await deadline(reader.read(), PROMPT_MS, "first frame");

    const del = await fetch(url, { method: "DELETE", headers });
    expect(del.status).toBe(200);

    // The stream must really end; a timeout fails the test.
    let end = await deadline(reader.read(), PROMPT_MS, "end of stream");
    while (!end.done) end = await deadline(reader.read(), PROMPT_MS, "end of stream");

    const stale = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/list" }),
    });
    expect(stale.status).toBe(404);
    await Bun.sleep(50);
    expect(warnings).toEqual([]);
  }, 15_000);

  test("a session whose close rejects is logged and the others still close", async () => {
    const warnings: { msg: string; fields: unknown }[] = [];
    const logger: Logger = {
      trace: () => undefined,
      debug: () => undefined,
      info: () => undefined,
      warn: (msg, fields) => {
        warnings.push({ msg, fields });
      },
      error: () => undefined,
    };
    const started = new AbortController();
    const drained = new AbortController();
    const fx = await makeMcpFixture({
      label: "mcp-close",
      logger,
      mcpShutdown: { started: started.signal, drained: drained.signal },
    });
    cleanup.push(fx.stop);
    const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: fx.app.fetch });
    cleanup.push(() => server.stop(true));
    const url = `http://127.0.0.1:${server.port}/mcp`;
    const a = await initialize(url);
    const b = await initialize(url);

    const proto = WebStandardStreamableHTTPServerTransport.prototype;
    const original = proto.close;
    let calls = 0;
    proto.close = function (this: WebStandardStreamableHTTPServerTransport): Promise<void> {
      calls += 1;
      return calls === 1 ? Promise.reject(new Error("boom")) : original.call(this);
    };
    cleanup.push(() => {
      proto.close = original;
    });

    started.abort();
    const refused = await fetch(url, { headers: { ...b, accept: "text/event-stream" } });
    expect(refused.status).toBe(503);
    drained.abort();
    await Bun.sleep(50);

    expect(warnings).toEqual([
      {
        msg: "mcp session close failed",
        fields: { sessionId: a["mcp-session-id"], error: "boom" },
      },
    ]);
    const stale = await fetch(url, {
      method: "POST",
      headers: b,
      body: JSON.stringify({ jsonrpc: "2.0", id: 4, method: "tools/list" }),
    });
    expect(stale.status).toBe(404);
  }, 15_000);
});
