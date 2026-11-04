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

import { createGatewayRoutes } from "../src/routes";
import {
  createWebSocketTransport,
  type WebSocketLike,
  type WebSocketTransport,
  type WebSocketTransportOptions,
} from "../src/webSocketTransport";

const POLICY =
  '<?xml version="1.0"?><cross-domain-policy><allow-access-from domain="*" to-ports="*" /></cross-domain-policy>';

type Listener = (ev: never) => void;

/**
 * Doble de un WebSocket del navegador y de la pasarela del sprint 35 a la vez. Los eventos se
 * entregan como tareas (`setTimeout`), igual que en el navegador; el `close` del cliente llega
 * también después, como en un WebSocket real.
 */
class FakeSocket implements WebSocketLike {
  readonly sent: string[] = [];
  closedByClient: number | null = null;
  private readonly listeners = new Map<string, Listener[]>();
  private finished = false;

  constructor(readonly url: string) {}

  addEventListener(type: string, cb: Listener): void {
    const list = this.listeners.get(type) ?? [];
    list.push(cb);
    this.listeners.set(type, list);
  }

  send(data: string): void {
    if (this.finished) throw new Error("send on a closed socket");
    this.sent.push(data);
  }

  close(code?: number): void {
    if (this.closedByClient !== null) return;
    this.closedByClient = code ?? 1005;
    this.later(() => this.finish(code ?? 1005));
  }

  /** La pasarela acepta el WebSocket (el servidor aún no ha hablado). */
  accept(): Promise<void> {
    return this.later(() => this.fire("open", {}));
  }

  /** Un paquete del servidor, ya sin su `0x00`. */
  message(data: unknown): Promise<void> {
    return this.later(() => this.fire("message", { data }));
  }

  /** La pasarela cierra con `code`. */
  serverClose(code: number): Promise<void> {
    return this.later(() => {
      if (code !== 1000) this.fire("error", {});
      this.finish(code);
    });
  }

  private finish(code: number): void {
    if (this.finished) return;
    this.finished = true;
    this.fire("close", { code, reason: "" });
  }

  private fire(type: string, ev: object): void {
    for (const cb of this.listeners.get(type) ?? [])
      (cb as (e: object) => void)(ev);
  }

  private later(fn: () => void): Promise<void> {
    return new Promise((r) =>
      setTimeout(() => {
        fn();
        r();
      }, 0),
    );
  }
}

const cleanups: Array<() => void> = [];

afterEach(() => {
  for (const fn of cleanups.splice(0).reverse()) fn();
});

const routes = createGatewayRoutes({ base: "ws://127.0.0.1:8090" });

/** Un transporte sin espera entre intentos (cola propia con separación 0). */
function makeTransport(extra: Partial<WebSocketTransportOptions> = {}): {
  t: WebSocketTransport;
  sockets: FakeSocket[];
  lines: Array<[SessionId, string]>;
  statuses: Array<[SessionId, LinkStatus, string | undefined]>;
} {
  const sockets: FakeSocket[] = [];
  const t = createWebSocketTransport({
    resolveUrl: routes.resolve,
    queues: createConnectQueueRegistry({ clock: systemClock, spacingMs: 0 }),
    createSocket: (url) => {
      const s = new FakeSocket(url);
      sockets.push(s);
      return s;
    },
    ...extra,
  });
  const lines: Array<[SessionId, string]> = [];
  const statuses: Array<[SessionId, LinkStatus, string | undefined]> = [];
  t.onLine((s, l) => lines.push([s, l]));
  t.onStatus((s, st, d) => statuses.push([s, st, d]));
  cleanups.push(() => {
    for (const id of t.stats().live) t.close(id);
  });
  return { t, sockets, lines, statuses };
}

const ep = (role: Endpoint["role"] = "login", port = 1135): Endpoint => ({
  host: "127.0.0.1",
  port,
  role,
});

async function rejection(p: Promise<void>): Promise<TransportOpenErrorCode> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(TransportOpenError);
    return (e as TransportOpenError).code;
  }
  throw new Error("expected rejection");
}

const tick = (ms = 5): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Abre `sid` como lo haría la pasarela: acepta y manda la política XML. */
async function openLink(
  t: WebSocketTransport,
  sockets: FakeSocket[],
  sid: SessionId = "h1",
  endpoint: Endpoint = ep(),
): Promise<FakeSocket> {
  const opened = t.open(sid, endpoint);
  const sock = sockets.at(-1) as FakeSocket;
  await sock.accept();
  await sock.message(POLICY);
  await opened;
  return sock;
}

describe("WebSocketTransport", () => {
  it("routes login and game endpoints to the gateway paths", async () => {
    const { t, sockets } = makeTransport();
    await openLink(t, sockets, "h1", ep("login"));
    await openLink(t, sockets, "h2", {
      host: "10.0.0.7",
      port: 5555,
      role: "game",
    });
    expect(sockets.map((s) => s.url)).toEqual([
      "ws://127.0.0.1:8090/login",
      "ws://127.0.0.1:8090/game",
    ]);
  });

  it("stays connecting until the first server message, then opens", async () => {
    const { t, sockets, statuses } = makeTransport();
    let resolved = false;
    const opened = t.open("h1", ep()).then(() => {
      resolved = true;
    });
    const sock = sockets[0] as FakeSocket;
    await sock.accept();
    expect(resolved).toBe(false);
    expect(statuses.map(([, s]) => s)).toEqual(["connecting"]);
    t.send("h1", "AL"); // S6: aún no está abierto
    expect(t.stats().dropped).toBe(1);
    expect(sock.sent).toEqual([]);
    await sock.message(POLICY);
    await opened;
    expect(statuses.map(([, s]) => s)).toEqual(["connecting", "open"]);
  });

  it("delivers one line per message in order", async () => {
    const { t, sockets, lines } = makeTransport();
    const sock = await openLink(t, sockets);
    await sock.message("HCabcdefghijklmnopqrstuvwxyzabcdef");
    await sock.message("Dañar");
    await sock.message("AlEf");
    expect(lines).toEqual([
      ["h1", "HCabcdefghijklmnopqrstuvwxyzabcdef"],
      ["h1", "Dañar"],
      ["h1", "AlEf"],
    ]);
    expect(t.stats().bytesIn).toBeGreaterThan(0);
  });

  it("drops the policy line, empty and binary messages", async () => {
    const { t, sockets, lines } = makeTransport();
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    cleanups.push(() => err.mockRestore());
    const sock = await openLink(t, sockets);
    await sock.message(POLICY);
    await sock.message("");
    await sock.message(new Uint8Array([65, 66]));
    await sock.message("HG");
    expect(lines).toEqual([["h1", "HG"]]);
  });

  it("send writes the bare line, keeps inner newlines and counts utf8", async () => {
    const { t, sockets } = makeTransport();
    const sock = await openLink(t, sockets);
    t.send("h1", "1.43.7e|es");
    t.send("h1", "cuenta\n#1abc");
    t.send("h1", "ñu");
    expect(sock.sent).toEqual(["1.43.7e|es", "cuenta\n#1abc", "ñu"]);
    expect(t.stats().bytesOut).toBe(10 + 12 + 3);
  });

  it("send throws RangeError on a null char or a line over 8192", () => {
    const { t } = makeTransport();
    expect(() => t.send("h1", "a\0b")).toThrow(RangeError);
    expect(() => t.send("h1", "x".repeat(8193))).toThrow(RangeError);
    expect(() => t.send("h1", "")).toThrow(RangeError);
    expect(t.stats().dropped).toBe(0);
  });

  it("send on a closed link is dropped and counted", async () => {
    const { t, sockets } = makeTransport();
    t.send("h1", "AL"); // sin enlace
    expect(t.stats().dropped).toBe(1);
    const sock = await openLink(t, sockets);
    t.close("h1");
    t.send("h1", "AL");
    expect(t.stats().dropped).toBe(2);
    expect(sock.sent).toEqual([]);
  });

  it("open twice on the same session rejects busy; invalid input rejects invalid", async () => {
    const { t, sockets, statuses } = makeTransport();
    await openLink(t, sockets);
    const before = statuses.length;
    expect(await rejection(t.open("h1", ep()))).toBe("busy");
    expect(statuses).toHaveLength(before); // S2: un rechazo no emite estados
    expect(await rejection(t.open("zz" as SessionId, ep()))).toBe("invalid");
    expect(
      await rejection(t.open("h2", { host: "", port: 1, role: "login" })),
    ).toBe("invalid");
    expect(t.stats().live).toEqual(["h1"]);
  });

  it("an endpoint outside the table rejects forbidden without a socket", async () => {
    const { t, sockets, statuses } = makeTransport({
      resolveUrl: (e) => (e.role === "login" ? "ws://x/login" : null),
    });
    expect(await rejection(t.open("h1", ep("game", 15555)))).toBe("forbidden");
    expect(sockets).toHaveLength(0);
    expect(statuses).toEqual([]);
  });

  it("open beyond maxSessions rejects limit", async () => {
    const { t, sockets } = makeTransport({ maxSessions: 2 });
    await openLink(t, sockets, "h1");
    await openLink(t, sockets, "h2");
    expect(await rejection(t.open("h3", ep()))).toBe("limit");
    t.close("h1");
    await openLink(t, sockets, "h3");
    expect(t.stats().live.sort()).toEqual(["h2", "h3"]);
  });

  it("eight heroes get eight sockets (Héroes, T5)", async () => {
    const { t, sockets } = makeTransport();
    const ids: SessionId[] = ["h1", "h2", "h3", "h4", "h5", "h6", "h7", "h8"];
    for (const id of ids) await openLink(t, sockets, id, ep("game", 15555));
    expect(sockets).toHaveLength(8);
    expect(new Set(sockets)).toHaveProperty("size", 8);
    expect(t.stats().live.sort()).toEqual(ids);
    sockets[3]?.message("GM|+1");
    await tick();
    t.send("h6", "BD");
    expect(sockets[5]?.sent).toEqual(["BD"]);
    expect(sockets.filter((s) => s.sent.length > 0)).toHaveLength(1);
  });

  it("gateway refusing (1013) before any message emits error then closed and rejects refused", async () => {
    const { t, sockets, statuses } = makeTransport();
    const result = rejection(t.open("h1", ep()));
    const sock = sockets[0] as FakeSocket;
    await sock.accept();
    await sock.serverClose(1013);
    expect(await result).toBe("refused");
    expect(statuses).toEqual([
      ["h1", "connecting", undefined],
      ["h1", "error", "WS1013"],
      ["h1", "closed", "error"],
    ]);
    expect(t.stats().live).toEqual([]);
  });

  it("an unreachable gateway (1006 without open) rejects refused", async () => {
    const { t, sockets, statuses } = makeTransport();
    const result = rejection(t.open("h1", ep()));
    await (sockets[0] as FakeSocket).serverClose(1006);
    expect(await result).toBe("refused");
    expect(statuses[1]).toEqual(["h1", "error", "WS1006"]);
  });

  it("a factory that throws (bad url) rejects refused", async () => {
    const { t, statuses } = makeTransport({
      createSocket: () => {
        throw new SyntaxError("bad url");
      },
    });
    expect(await rejection(t.open("h1", ep()))).toBe("refused");
    expect(statuses.map(([, s, d]) => `${s}:${d ?? ""}`)).toEqual([
      "connecting:",
      "error:WSurl",
      "closed:error",
    ]);
  });

  it("connect timeout rejects timeout and closes the socket", async () => {
    const clock = createFakeClock(0);
    const { t, sockets, statuses } = makeTransport({
      clock,
      connectTimeoutMs: 100,
    });
    const result = rejection(t.open("h1", ep()));
    const sock = sockets[0] as FakeSocket;
    await sock.accept(); // la pasarela acepta pero el servidor no habla
    clock.advance(100);
    expect(await result).toBe("timeout");
    expect(statuses.map(([, s, d]) => `${s}:${d ?? ""}`)).toEqual([
      "connecting:",
      "error:timeout",
      "closed:error",
    ]);
    expect(sock.closedByClient).toBe(1000);
    expect(t.stats().live).toEqual([]);
  });

  it("local close emits closed local once and no later lines", async () => {
    const { t, sockets, lines, statuses } = makeTransport();
    const sock = await openLink(t, sockets);
    t.close("h1");
    // `closed` sale antes de que `close` devuelva.
    expect(statuses.map(([, s, d]) => `${s}:${d ?? ""}`)).toEqual([
      "connecting:",
      "open:",
      "closed:local",
    ]);
    expect(sock.closedByClient).toBe(1000);
    await sock.message("LATE");
    t.close("h1"); // sin enlace: no hace nada
    await tick(20);
    expect(lines).toEqual([]);
    expect(statuses.filter(([, s]) => s === "closed")).toHaveLength(1);
  });

  it("close while connecting rejects closed and emits closed local", async () => {
    const { t, sockets, statuses } = makeTransport();
    const result = rejection(t.open("h1", ep()));
    t.close("h1");
    expect(await result).toBe("closed");
    expect(statuses.map(([, s, d]) => `${s}:${d ?? ""}`)).toEqual([
      "connecting:",
      "closed:local",
    ]);
    await tick(20);
    expect(statuses).toHaveLength(2);
    expect(sockets[0]?.closedByClient).toBe(1000);
  });

  it("remote close (1000) emits closed remote once and frees the session", async () => {
    const { t, sockets, statuses } = makeTransport();
    const sock = await openLink(t, sockets);
    await sock.serverClose(1000);
    await tick(20);
    expect(statuses.filter(([, s]) => s === "closed")).toEqual([
      ["h1", "closed", "remote"],
    ]);
    expect(t.stats().live).toEqual([]);
    await openLink(t, sockets); // S9: la sesión queda libre
    expect(t.stats().live).toEqual(["h1"]);
  });

  it("an abnormal close after open is error then closed error", async () => {
    const { t, sockets, statuses } = makeTransport();
    const sock = await openLink(t, sockets);
    await sock.serverClose(1011);
    expect(statuses.slice(2)).toEqual([
      ["h1", "error", "WS1011"],
      ["h1", "closed", "error"],
    ]);
  });

  it("a rejected message (1003) is logged without its content", async () => {
    const { t, sockets, statuses } = makeTransport();
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    cleanups.push(() => err.mockRestore());
    const sock = await openLink(t, sockets);
    t.send("h1", "cuenta\n#1secreto");
    await sock.serverClose(1003);
    expect(statuses.at(-2)).toEqual(["h1", "error", "WS1003"]);
    expect(err).toHaveBeenCalled();
    for (const call of err.mock.calls) {
      expect(call.join(" ")).not.toContain("#1secreto");
    }
  });

  it("close while queued rejects closed and emits closed cancelled", async () => {
    const clock = createFakeClock(0);
    const { t, sockets, statuses } = makeTransport({
      queues: createConnectQueueRegistry({ clock, spacingMs: 750 }),
    });
    await openLink(t, sockets, "h1"); // la cola ociosa lo lanza en el acto
    const result = rejection(t.open("h2", ep()));
    expect(statuses.filter(([s]) => s === "h2")).toEqual([]); // en cola: sin `connecting`
    t.close("h2");
    expect(statuses.filter(([s]) => s === "h2")).toEqual([
      ["h2", "closed", "cancelled"],
    ]);
    expect(await result).toBe("closed");
    clock.advance(5000);
    expect(statuses.filter(([s]) => s === "h2")).toHaveLength(1);
    expect(clock.pending()).toBe(0);
    expect(sockets).toHaveLength(1);
  });

  it("two opens to the same destination start 750 ms apart", async () => {
    const clock = createFakeClock(0);
    const { t, sockets, statuses } = makeTransport({
      clock,
      queues: createConnectQueueRegistry({ clock, spacingMs: 750 }),
    });
    void t.open("h1", ep()).catch(() => {});
    void t.open("h2", ep()).catch(() => {});
    expect(sockets).toHaveLength(1);
    clock.advance(749);
    expect(sockets).toHaveLength(1);
    clock.advance(1);
    expect(sockets).toHaveLength(2);
    expect(statuses.filter(([, s]) => s === "connecting")).toHaveLength(2);
  });

  it("a throwing listener does not block the others", async () => {
    const { t, sockets, lines } = makeTransport();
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
    const sock = await openLink(t, sockets);
    await sock.message("AB");
    off(); // darse de baja no rompe nada
    await sock.message("CD");
    expect(lines).toEqual([
      ["h1", "AB"],
      ["h1", "CD"],
    ]);
    expect(seen).toEqual(["AB"]);
    expect(err).toHaveBeenCalled();
    for (const call of err.mock.calls) {
      expect(call.join(" ")).not.toContain("#1abc");
      expect(call.join(" ")).not.toContain("AB");
    }
  });

  it("a listener may close the link and later messages are ignored", async () => {
    const { t, sockets, lines } = makeTransport();
    t.onLine((s, l) => {
      if (l === "AB") t.close(s);
    });
    const sock = await openLink(t, sockets);
    await sock.message("AB");
    await sock.message("CD");
    expect(lines).toEqual([["h1", "AB"]]);
  });
});

describe("createGatewayRoutes", () => {
  it("maps by role and lets an exact endpoint override it", () => {
    const r = createGatewayRoutes({
      base: "wss://pippop.shop/",
      byEndpoint: { "GAME2.local:5556": "/game2" },
    });
    expect(r.resolve(ep("login"))).toBe("wss://pippop.shop/login");
    expect(r.resolve(ep("game", 15555))).toBe("wss://pippop.shop/game");
    expect(r.resolve({ host: "game2.local", port: 5556, role: "game" })).toBe(
      "wss://pippop.shop/game2",
    );
  });

  it("rejects a base that is not ws or wss and paths with odd characters", () => {
    expect(() => createGatewayRoutes({ base: "http://x" })).toThrow(RangeError);
    expect(() => createGatewayRoutes({ base: "ws://x/y" })).toThrow(RangeError);
    expect(() =>
      createGatewayRoutes({ base: "ws://x", paths: { game: "game" } }),
    ).toThrow(RangeError);
  });
});
