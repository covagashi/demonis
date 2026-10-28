import {
  createFakeClock,
  createReplayTransport,
  type Endpoint,
  type LinkStatus,
  type SessionId,
  type Transport,
  TransportOpenError,
} from "@dc/game-core";
import type { FixtureRecord } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { createOpenPolicy } from "../../src/main/endpointPolicy";
import {
  createSessionHost,
  type IpcMainLike,
  type NetEventTarget,
} from "../../src/main/sessionHost";
import { IPC, type NetEvent, type OpenResult } from "../../src/shared/ipc";

const WINDOW_ID = 7;
const login: Endpoint = { host: "127.0.0.1", port: 1135, role: "login" };

class FakeIpc implements IpcMainLike {
  handlers = new Map<
    string,
    (event: { senderId: number }, ...args: unknown[]) => unknown
  >();
  listeners = new Map<
    string,
    (event: { senderId: number }, ...args: unknown[]) => void
  >();
  handle(
    channel: string,
    fn: (e: { senderId: number }, ...a: unknown[]) => unknown,
  ) {
    this.handlers.set(channel, fn);
  }
  on(channel: string, fn: (e: { senderId: number }, ...a: unknown[]) => void) {
    this.listeners.set(channel, fn);
  }
  removeHandler(channel: string) {
    this.handlers.delete(channel);
  }
  removeAllListeners(channel: string) {
    this.listeners.delete(channel);
  }
  invoke(channel: string, senderId: number, ...args: unknown[]) {
    const fn = this.handlers.get(channel);
    if (fn === undefined) throw new Error(`sin manejador ${channel}`);
    return fn({ senderId }, ...args) as Promise<OpenResult>;
  }
  send(channel: string, senderId: number, ...args: unknown[]) {
    this.listeners.get(channel)?.({ senderId }, ...args);
  }
}

/** Transport falso que anota llamadas y deja emitir a mano. */
class FakeBackend implements Transport {
  opened: Array<[SessionId, Endpoint]> = [];
  sent: Array<[SessionId, string]> = [];
  closed: SessionId[] = [];
  openError: Error | null = null;
  lineCbs: Array<(s: SessionId, l: string) => void> = [];
  statusCbs: Array<(s: SessionId, st: LinkStatus, d?: string) => void> = [];
  async open(s: SessionId, e: Endpoint) {
    this.opened.push([s, e]);
    if (this.openError !== null) throw this.openError;
  }
  send(s: SessionId, l: string) {
    this.sent.push([s, l]);
  }
  close(s: SessionId) {
    this.closed.push(s);
  }
  onLine(cb: (s: SessionId, l: string) => void) {
    this.lineCbs.push(cb);
    return () => {
      this.lineCbs = this.lineCbs.filter((c) => c !== cb);
    };
  }
  onStatus(cb: (s: SessionId, st: LinkStatus, d?: string) => void) {
    this.statusCbs.push(cb);
    return () => {
      this.statusCbs = this.statusCbs.filter((c) => c !== cb);
    };
  }
  line(s: SessionId, l: string) {
    for (const cb of this.lineCbs) cb(s, l);
  }
  status(s: SessionId, st: LinkStatus, d?: string) {
    for (const cb of this.statusCbs) cb(s, st, d);
  }
}

function setup(policy = createOpenPolicy(), backend = new FakeBackend()) {
  const ipc = new FakeIpc();
  const sends: Array<{ channel: string; payload: NetEvent[] }> = [];
  const target: NetEventTarget & { destroyed: boolean } = {
    id: WINDOW_ID,
    destroyed: false,
    send: (channel, payload) => sends.push({ channel, payload }),
    isDestroyed() {
      return this.destroyed;
    },
  };
  const host = createSessionHost({ backend, ipc, target, policy });
  return { backend, ipc, target, host, sends };
}

describe("session host", () => {
  it("host rejects a sender that is not the window", async () => {
    const { backend, ipc } = setup();
    expect(await ipc.invoke(IPC.netOpen, 99, "h1", login)).toEqual({
      ok: false,
      code: "forbidden",
    });
    ipc.send(IPC.netSend, 99, "h1", "AL");
    ipc.send(IPC.netClose, 99, "h1");
    expect(backend.opened).toEqual([]);
    expect(backend.sent).toEqual([]);
    expect(backend.closed).toEqual([]);
  });

  it("host returns invalid for a bad session id", async () => {
    const { backend, ipc } = setup();
    for (const [sid, ep] of [
      ["h9", login],
      ["x", login],
      [1, login],
      ["h1", { host: "", port: 1135, role: "login" }],
      ["h1", { host: "a", port: 70000, role: "login" }],
      ["h1", { host: "a", port: 1, role: "other" }],
      ["h1", null],
    ] as const) {
      expect(await ipc.invoke(IPC.netOpen, WINDOW_ID, sid, ep)).toEqual({
        ok: false,
        code: "invalid",
      });
    }
    expect(backend.opened).toEqual([]);
    // Entradas inválidas de send y close se ignoran.
    ipc.send(IPC.netSend, WINDOW_ID, "h9", "AL");
    ipc.send(IPC.netSend, WINDOW_ID, "h1", "");
    ipc.send(IPC.netSend, WINDOW_ID, "h1", "a\0b");
    ipc.send(IPC.netSend, WINDOW_ID, "h1", "x".repeat(8193));
    ipc.send(IPC.netSend, WINDOW_ID, "h1", 5);
    ipc.send(IPC.netClose, WINDOW_ID, "h0");
    expect(backend.sent).toEqual([]);
    expect(backend.closed).toEqual([]);
  });

  it("host applies the policy and passes a copy of the endpoint", async () => {
    const policy = {
      allows: (_s: string, e: Endpoint) => e.port === 1135,
      observe: () => {},
    };
    const { backend, ipc } = setup(policy);
    const dirty = { host: "127.0.0.1", port: 1135, role: "login", extra: 1 };
    expect(await ipc.invoke(IPC.netOpen, WINDOW_ID, "h1", dirty)).toEqual({
      ok: true,
    });
    expect(backend.opened[0]?.[1]).toEqual(login);
    expect(backend.opened[0]?.[1]).not.toBe(dirty);
    expect(
      await ipc.invoke(IPC.netOpen, WINDOW_ID, "h2", {
        host: "127.0.0.1",
        port: 2,
        role: "game",
      }),
    ).toEqual({ ok: false, code: "forbidden" });
    expect(backend.opened).toHaveLength(1);
  });

  it("host maps backend rejections to codes and never throws", async () => {
    const { backend, ipc } = setup();
    backend.openError = new TransportOpenError("busy");
    expect(await ipc.invoke(IPC.netOpen, WINDOW_ID, "h1", login)).toEqual({
      ok: false,
      code: "busy",
    });
    backend.openError = new Error("EXPLOTO");
    expect(await ipc.invoke(IPC.netOpen, WINDOW_ID, "h1", login)).toEqual({
      ok: false,
      code: "refused",
    });
  });

  it("host batches lines and keeps order with status events", async () => {
    const { backend, sends } = setup();
    backend.status("h1", "connecting");
    backend.status("h1", "open");
    backend.line("h1", "HCabc");
    backend.line("h1", "Af0");
    backend.line("h2", "HG");
    backend.line("h1", "AlK1");
    backend.status("h1", "closed", "remote");
    backend.line("h1", "late");
    expect(sends).toEqual([]); // nada hasta la siguiente microtarea
    await Promise.resolve();
    expect(sends).toHaveLength(1);
    expect(sends[0]?.channel).toBe(IPC.netEvents);
    expect(sends[0]?.payload).toEqual([
      { type: "status", sessionId: "h1", status: "connecting" },
      { type: "status", sessionId: "h1", status: "open" },
      { type: "lines", sessionId: "h1", lines: ["HCabc", "Af0"] },
      { type: "lines", sessionId: "h2", lines: ["HG"] },
      { type: "lines", sessionId: "h1", lines: ["AlK1"] },
      { type: "status", sessionId: "h1", status: "closed", detail: "remote" },
      { type: "lines", sessionId: "h1", lines: ["late"] },
    ]);
    // Un segundo lote es otro envío.
    backend.line("h1", "next");
    await Promise.resolve();
    expect(sends).toHaveLength(2);
  });

  it("host does not send to a destroyed window", async () => {
    const { backend, target, sends } = setup();
    target.destroyed = true;
    backend.line("h1", "x");
    await Promise.resolve();
    expect(sends).toEqual([]);
  });

  it("host feeds link lines to the policy with the role of the link", async () => {
    const seen: Array<[string, string, string]> = [];
    const policy = {
      allows: () => true,
      observe: (s: string, role: string, line: string) =>
        seen.push([s, role, line]),
    };
    const { backend, ipc } = setup(policy);
    await ipc.invoke(IPC.netOpen, WINDOW_ID, "h1", login);
    backend.line("h1", "AYK127.0.0.1:15555;17");
    expect(seen).toEqual([["h1", "login", "AYK127.0.0.1:15555;17"]]);
    backend.status("h1", "closed", "remote");
    backend.line("h1", "stray");
    expect(seen).toHaveLength(1); // sin rol conocido, no se observa
  });

  it("host forwards valid send and close", () => {
    const { backend, ipc } = setup();
    ipc.send(IPC.netSend, WINDOW_ID, "h3", "cuenta\n#1abc");
    ipc.send(IPC.netClose, WINDOW_ID, "h3");
    expect(backend.sent).toEqual([["h3", "cuenta\n#1abc"]]);
    expect(backend.closed).toEqual(["h3"]);
  });

  it("host closeAll closes every live link", async () => {
    // Con un ReplayTransport real: dos enlaces abiertos, closeAll deja ambos cerrados.
    const records: FixtureRecord[] = [
      { t: 0, dir: "in", s: "h1", ch: "login", line: "HCaaaa" },
      { t: 0, dir: "in", s: "h2", ch: "login", line: "HCbbbb" },
    ];
    const clock = createFakeClock(0);
    const backend = createReplayTransport(records, { clock, speed: 0 });
    const { host, ipc, sends } = setup(createOpenPolicy(), backend as never);
    const a = ipc.invoke(IPC.netOpen, WINDOW_ID, "h1", login);
    const b = ipc.invoke(IPC.netOpen, WINDOW_ID, "h2", login);
    clock.advance(0);
    expect(await a).toEqual({ ok: true });
    expect(await b).toEqual({ ok: true });
    host.closeAll();
    await Promise.resolve();
    const closed = sends
      .flatMap((s) => s.payload)
      .filter((e) => e.type === "status" && e.status === "closed");
    expect(closed.map((e) => e.sessionId).sort()).toEqual(["h1", "h2"]);
    // Y la sesión vuelve a poder abrirse.
    const again = ipc.invoke(IPC.netOpen, WINDOW_ID, "h1", login);
    clock.advance(0);
    expect(await again).toEqual({ ok: true });
  });

  it("host activeSessions counts links until they close", async () => {
    const { host, ipc, backend } = setup();
    expect(host.activeSessions()).toBe(0);
    expect(await ipc.invoke(IPC.netOpen, WINDOW_ID, "h1", login)).toEqual({
      ok: true,
    });
    await ipc.invoke(IPC.netOpen, WINDOW_ID, "h2", login);
    expect(host.activeSessions()).toBe(2);
    backend.status("h1", "closed");
    expect(host.activeSessions()).toBe(1);
  });

  it("host dispose removes the handlers and closes the links", () => {
    const { backend, ipc, host } = setup();
    host.dispose();
    expect(ipc.handlers.size).toBe(0);
    expect(ipc.listeners.size).toBe(0);
    expect(backend.closed).toHaveLength(8);
    expect(backend.lineCbs).toHaveLength(0);
    expect(backend.statusCbs).toHaveLength(0);
  });
});
