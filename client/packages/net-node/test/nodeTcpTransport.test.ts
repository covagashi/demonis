import net from "node:net";

import {
  createConnectQueueRegistry,
  createFakeClock,
  type Endpoint,
  type LinkStatus,
  type SessionId,
  systemClock,
  TransportOpenError,
  type TransportOpenErrorCode,
} from "@dc/game-core";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createNodeTcpTransport,
  type NodeTcpTransport,
  type NodeTcpTransportOptions,
} from "../src/nodeTcpTransport";

const POLICY =
  '<?xml version="1.0"?><cross-domain-policy><allow-access-from domain="*" to-ports="*" /></cross-domain-policy>';

interface FakeServer {
  port: number;
  sockets: net.Socket[];
  received: Buffer[];
  waitConnection: (n?: number) => Promise<net.Socket>;
  close: () => Promise<void>;
}

const cleanups: Array<() => Promise<void> | void> = [];

afterEach(async () => {
  for (const fn of cleanups.splice(0).reverse()) await fn();
});

async function startServer(
  handler?: (s: net.Socket) => void,
): Promise<FakeServer> {
  const sockets: net.Socket[] = [];
  const received: Buffer[] = [];
  const server = net.createServer((s) => {
    sockets.push(s);
    s.on("data", (d) => received.push(d));
    s.on("error", () => {});
    handler?.(s);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as net.AddressInfo).port;
  const fake: FakeServer = {
    port,
    sockets,
    received,
    waitConnection: async (n = 1) => {
      await until(() => sockets.length >= n);
      return sockets[n - 1] as net.Socket;
    },
    close: () =>
      new Promise<void>((resolve) => {
        for (const s of sockets) s.destroy();
        server.close(() => resolve());
      }),
  };
  cleanups.push(() => fake.close());
  return fake;
}

/** Un transporte sin espera entre intentos (cola propia con separación 0). */
function makeTransport(extra: NodeTcpTransportOptions = {}): {
  t: NodeTcpTransport;
  lines: Array<[SessionId, string]>;
  statuses: Array<[SessionId, LinkStatus, string | undefined]>;
} {
  const t = createNodeTcpTransport({
    queues: createConnectQueueRegistry({ clock: systemClock, spacingMs: 0 }),
    ...extra,
  });
  const lines: Array<[SessionId, string]> = [];
  const statuses: Array<[SessionId, LinkStatus, string | undefined]> = [];
  t.onLine((s, l) => lines.push([s, l]));
  t.onStatus((s, st, d) => statuses.push([s, st, d]));
  cleanups.push(() => {
    for (const id of t.stats().live) t.close(id);
  });
  return { t, lines, statuses };
}

const ep = (port: number, role: Endpoint["role"] = "login"): Endpoint => ({
  host: "127.0.0.1",
  port,
  role,
});

async function until(cond: () => boolean, ms = 3000): Promise<void> {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error("until: timeout");
    await new Promise((r) => setTimeout(r, 5));
  }
}

async function rejection(p: Promise<void>): Promise<TransportOpenErrorCode> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(TransportOpenError);
    return (e as TransportOpenError).code;
  }
  throw new Error("expected rejection");
}

const nul = (s: string): Buffer => Buffer.from(`${s}\0`, "utf8");

describe("NodeTcpTransport", () => {
  it("delivers lines split across chunks and several per chunk", async () => {
    const server = await startServer();
    const { t, lines } = makeTransport();
    await t.open("h1", ep(server.port));
    const sock = await server.waitConnection();
    sock.write(Buffer.concat([nul("AB"), nul("CD"), Buffer.from("E")]));
    await until(() => lines.length >= 2);
    sock.write(Buffer.from("F\0GH"));
    await until(() => lines.length >= 3);
    sock.write(Buffer.from("I\0"));
    await until(() => lines.length >= 4);
    expect(lines).toEqual([
      ["h1", "AB"],
      ["h1", "CD"],
      ["h1", "EF"],
      ["h1", "GHI"],
    ]);
    expect(t.stats().bytesIn).toBeGreaterThan(0);
  });

  it("drops the policy line and empty messages", async () => {
    const server = await startServer();
    const { t, lines } = makeTransport();
    await t.open("h1", ep(server.port));
    const sock = await server.waitConnection();
    sock.write(nul(POLICY));
    sock.write(Buffer.from("\0\0", "utf8"));
    sock.write(nul("HCabcdefghijklmnopqrstuvwxyzabcdef"));
    await until(() => lines.length >= 1);
    // Da tiempo a que llegue cualquier cosa de más.
    await new Promise((r) => setTimeout(r, 30));
    expect(lines).toEqual([["h1", "HCabcdefghijklmnopqrstuvwxyzabcdef"]]);
  });

  it("keeps a multibyte char split across chunks", async () => {
    const server = await startServer();
    const { t, lines } = makeTransport();
    await t.open("h1", ep(server.port));
    const sock = await server.waitConnection();
    const bytes = Buffer.from("Dañar\0", "utf8");
    const cut = bytes.indexOf(0xc3) + 1; // en mitad de la ñ
    sock.write(bytes.subarray(0, cut));
    await new Promise((r) => setTimeout(r, 20));
    sock.write(bytes.subarray(cut));
    await until(() => lines.length >= 1);
    expect(lines).toEqual([["h1", "Dañar"]]);
  });

  it("send writes utf8 plus newline and null and keeps inner newlines", async () => {
    const server = await startServer();
    const { t } = makeTransport();
    await t.open("h1", ep(server.port));
    await server.waitConnection();
    t.send("h1", "1.43.7e|es");
    t.send("h1", "cuenta\n#1abc");
    t.send("h1", "ñu");
    await until(
      () => Buffer.concat(server.received).length >= 10 + 2 + 12 + 2 + 3 + 2,
    );
    const got = Buffer.concat(server.received);
    expect(
      got.equals(Buffer.from("1.43.7e|es\n\0cuenta\n#1abc\n\0ñu\n\0", "utf8")),
    ).toBe(true);
    expect(t.stats().bytesOut).toBe(got.length);
  });

  it("send throws RangeError on a null char or a line over 8192", async () => {
    const { t } = makeTransport();
    expect(() => t.send("h1", "a\0b")).toThrow(RangeError);
    expect(() => t.send("h1", "x".repeat(8193))).toThrow(RangeError);
    expect(() => t.send("h1", "")).toThrow(RangeError);
    expect(t.stats().dropped).toBe(0);
  });

  it("send on a closed link is dropped and counted", async () => {
    const server = await startServer();
    const { t } = makeTransport();
    t.send("h1", "AL"); // sin enlace
    expect(t.stats().dropped).toBe(1);
    await t.open("h1", ep(server.port));
    t.close("h1");
    t.send("h1", "AL");
    expect(t.stats().dropped).toBe(2);
    expect(Buffer.concat(server.received).length).toBe(0);
  });

  it("open twice on the same session rejects busy", async () => {
    const server = await startServer();
    const { t, statuses } = makeTransport();
    await t.open("h1", ep(server.port));
    const before = statuses.length;
    expect(await rejection(t.open("h1", ep(server.port)))).toBe("busy");
    expect(statuses).toHaveLength(before); // S2: un rechazo no emite estados
    expect(await rejection(t.open("zz", ep(server.port)))).toBe("invalid");
    expect(
      await rejection(t.open("h2", { host: "", port: 1, role: "login" })),
    ).toBe("invalid");
    expect(t.stats().live).toEqual(["h1"]);
  });

  it("open beyond maxSessions rejects limit", async () => {
    const server = await startServer();
    const { t } = makeTransport({ maxSessions: 2 });
    await t.open("h1", ep(server.port));
    await t.open("h2", ep(server.port));
    expect(await rejection(t.open("h3", ep(server.port)))).toBe("limit");
    t.close("h1");
    await t.open("h3", ep(server.port));
    expect(t.stats().live.sort()).toEqual(["h2", "h3"]);
  });

  it("refused connection emits error then closed and rejects refused", async () => {
    // Puerto efímero libre: se abre un servidor y se cierra.
    const probe = net.createServer();
    await new Promise<void>((r) => probe.listen(0, "127.0.0.1", r));
    const port = (probe.address() as net.AddressInfo).port;
    await new Promise<void>((r) => probe.close(() => r()));

    const { t, statuses } = makeTransport();
    expect(await rejection(t.open("h1", ep(port)))).toBe("refused");
    expect(statuses.map(([, s]) => s)).toEqual([
      "connecting",
      "error",
      "closed",
    ]);
    expect(statuses[1]?.[2]).toBe("ECONNREFUSED");
    expect(statuses[2]?.[2]).toBe("error");
    expect(t.stats().live).toEqual([]);
  });

  it("connect timeout rejects timeout", async () => {
    // Sin salir de 127.0.0.1: un socket que nunca conecta (costura `connect`).
    const { t, statuses } = makeTransport({
      connectTimeoutMs: 100,
      connect: () => new net.Socket(),
    });
    expect(await rejection(t.open("h1", ep(9)))).toBe("timeout");
    expect(statuses.map(([, s]) => s)).toEqual([
      "connecting",
      "error",
      "closed",
    ]);
    expect(statuses[1]?.[2]).toBe("timeout");
    expect(statuses[2]?.[2]).toBe("error");
    expect(t.stats().live).toEqual([]);
  });

  it("local close emits closed local once and no later lines", async () => {
    const server = await startServer();
    const { t, lines, statuses } = makeTransport();
    await t.open("h1", ep(server.port));
    const sock = await server.waitConnection();
    t.close("h1");
    // `closed` sale antes de que `close` devuelva.
    expect(statuses.map(([, s, d]) => `${s}:${d ?? ""}`)).toEqual([
      "connecting:",
      "open:",
      "closed:local",
    ]);
    if (!sock.destroyed) sock.write(nul("LATE"));
    t.close("h1"); // sin enlace: no hace nada
    await new Promise((r) => setTimeout(r, 50));
    expect(lines).toEqual([]);
    expect(statuses.filter(([, s]) => s === "closed")).toHaveLength(1);
  });

  it("remote close emits closed remote once", async () => {
    const server = await startServer();
    const { t, statuses } = makeTransport();
    await t.open("h1", ep(server.port));
    const sock = await server.waitConnection();
    sock.end();
    await until(() => statuses.some(([, s]) => s === "closed"));
    await new Promise((r) => setTimeout(r, 30));
    const closed = statuses.filter(([, s]) => s === "closed");
    expect(closed).toEqual([["h1", "closed", "remote"]]);
    expect(t.stats().live).toEqual([]);
    // Y la sesión queda libre para el siguiente enlace (S9).
    await t.open("h1", ep(server.port));
    expect(t.stats().live).toEqual(["h1"]);
  });

  it("close while queued rejects closed and emits closed cancelled", async () => {
    const server = await startServer();
    const clock = createFakeClock(0);
    const { t, statuses } = makeTransport({
      queues: createConnectQueueRegistry({ clock, spacingMs: 750 }),
    });
    await t.open("h1", ep(server.port)); // la cola ociosa lo lanza en el acto
    const second = t.open("h2", ep(server.port));
    const result = rejection(second);
    expect(statuses.filter(([s]) => s === "h2")).toEqual([]); // en cola: sin `connecting`
    t.close("h2");
    expect(statuses.filter(([s]) => s === "h2")).toEqual([
      ["h2", "closed", "cancelled"],
    ]);
    expect(await result).toBe("closed");
    clock.advance(5000);
    expect(statuses.filter(([s]) => s === "h2")).toHaveLength(1);
    expect(clock.pending()).toBe(0);
    await server.waitConnection();
    expect(server.sockets).toHaveLength(1);
  });

  it("two opens to the same host and port start 750 ms apart", async () => {
    const server = await startServer();
    const t = createNodeTcpTransport({
      queues: createConnectQueueRegistry({
        clock: systemClock,
        spacingMs: 750,
      }),
    });
    cleanups.push(() => {
      for (const id of t.stats().live) t.close(id);
    });
    const starts: Record<string, number> = {};
    t.onStatus((s, st) => {
      if (st === "connecting") starts[s] = Date.now();
    });
    await Promise.all([
      t.open("h1", ep(server.port)),
      t.open("h2", ep(server.port)),
    ]);
    const gap = (starts.h2 as number) - (starts.h1 as number);
    expect(gap).toBeGreaterThanOrEqual(745); // jitter de temporizadores
    expect(gap).toBeLessThanOrEqual(850);
  });

  it("a throwing listener does not block the others", async () => {
    const server = await startServer();
    const { t, lines } = makeTransport();
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    cleanups.push(() => err.mockRestore());
    t.onLine(() => {
      throw new Error("secreto #1abc");
    });
    t.onStatus(() => {
      throw new Error("boom");
    });
    const seen: string[] = [];
    const off = t.onLine((_s, l) => seen.push(l));
    await t.open("h1", ep(server.port));
    const sock = await server.waitConnection();
    sock.write(nul("AB"));
    await until(() => lines.length >= 1 && seen.length >= 1);
    off(); // darse de baja no rompe nada
    sock.write(nul("CD"));
    await until(() => lines.length >= 2);
    expect(seen).toEqual(["AB"]);
    expect(err).toHaveBeenCalled();
    // Nunca se registra el contenido de la línea ni el mensaje del error.
    for (const call of err.mock.calls) {
      expect(call.join(" ")).not.toContain("#1abc");
      expect(call.join(" ")).not.toContain("AB");
    }
  });

  it("a listener may close the link mid-batch without receiving later lines", async () => {
    const server = await startServer();
    const { t, lines } = makeTransport();
    t.onLine((s, l) => {
      if (l === "AB") t.close(s);
    });
    await t.open("h1", ep(server.port));
    const sock = await server.waitConnection();
    sock.write(Buffer.concat([nul("AB"), nul("CD")]));
    await until(() => lines.length >= 1);
    await new Promise((r) => setTimeout(r, 30));
    expect(lines).toEqual([["h1", "AB"]]);
  });
});
