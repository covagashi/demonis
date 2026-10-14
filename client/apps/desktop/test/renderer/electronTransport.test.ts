import {
  type Endpoint,
  isTransportOpenErrorCode,
  type LinkStatus,
  type SessionId,
  type Transport,
  TransportOpenError,
} from "@dc/game-core";
import { describe, expect, it, vi } from "vitest";

import { createElectronTransport } from "../../src/renderer/net/electronTransport";

const login: Endpoint = { host: "127.0.0.1", port: 1135, role: "login" };

/** Puente falso: como el del preload, copia los errores dejando solo `message`. */
function fakeBridge() {
  let lineCbs: Array<(s: SessionId, l: string) => void> = [];
  let statusCbs: Array<(s: SessionId, st: LinkStatus, d?: string) => void> = [];
  const calls: string[] = [];
  let openImpl: () => Promise<void> = async () => {};
  const net: Transport = {
    open: async (s, e) => {
      calls.push(`open ${s} ${e.role}`);
      try {
        await openImpl();
      } catch (err) {
        throw new Error((err as Error).message); // contextBridge: se pierde la clase
      }
    },
    send: (s, l) => void calls.push(`send ${s} ${l}`),
    close: (s) => void calls.push(`close ${s}`),
    onLine: (cb) => {
      lineCbs.push(cb);
      return () => {
        lineCbs = lineCbs.filter((c) => c !== cb);
      };
    },
    onStatus: (cb) => {
      statusCbs.push(cb);
      return () => {
        statusCbs = statusCbs.filter((c) => c !== cb);
      };
    },
  };
  return {
    net,
    calls,
    setOpen: (fn: () => Promise<void>) => {
      openImpl = fn;
    },
    emitLine: (s: SessionId, l: string) => {
      for (const cb of lineCbs) cb(s, l);
    },
    emitStatus: (s: SessionId, st: LinkStatus, d?: string) => {
      for (const cb of statusCbs) cb(s, st, d);
    },
    subscriptions: () => lineCbs.length + statusCbs.length,
  };
}

describe("electron transport", () => {
  it("electron transport shares one bridge subscription between listeners", () => {
    const bridge = fakeBridge();
    const t = createElectronTransport(bridge.net);
    expect(bridge.subscriptions()).toBe(2); // una de líneas y una de estados
    const a: string[] = [];
    const b: string[] = [];
    const offA = t.onLine((s, l) => a.push(`${s}:${l}`));
    t.onLine((s, l) => b.push(`${s}:${l}`));
    t.onStatus((s, st, d) => a.push(`${s}:${st}:${d ?? ""}`));
    bridge.emitStatus("h1", "open");
    bridge.emitLine("h1", "HC");
    offA();
    bridge.emitLine("h1", "Af");
    expect(a).toEqual(["h1:open:", "h1:HC"]);
    expect(b).toEqual(["h1:HC", "h1:Af"]);
    expect(bridge.subscriptions()).toBe(2);
  });

  it("electron transport survives a throwing listener without logging content", () => {
    const bridge = fakeBridge();
    const t = createElectronTransport(bridge.net);
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const seen: string[] = [];
      t.onLine(() => {
        throw new Error("secreto #1abc");
      });
      t.onLine((_s, l) => seen.push(l));
      bridge.emitLine("h1", "AB");
      expect(seen).toEqual(["AB"]);
      expect(err).toHaveBeenCalledTimes(1);
      expect(err.mock.calls.flat().join(" ")).not.toContain("#1abc");
    } finally {
      err.mockRestore();
    }
  });

  it("electron transport rebuilds TransportOpenError from the message", async () => {
    const bridge = fakeBridge();
    const t = createElectronTransport(bridge.net);
    await expect(t.open("h1", login)).resolves.toBeUndefined();
    for (const code of [
      "busy",
      "limit",
      "forbidden",
      "timeout",
      "closed",
    ] as const) {
      bridge.setOpen(async () => {
        throw new TransportOpenError(code);
      });
      const rejected = await t.open("h1", login).catch((e: unknown) => e);
      expect(rejected).toBeInstanceOf(TransportOpenError);
      expect((rejected as TransportOpenError).code).toBe(code);
      expect(isTransportOpenErrorCode((rejected as Error).message)).toBe(true);
    }
    bridge.setOpen(async () => {
      throw new Error("algo raro");
    });
    const odd = await t.open("h1", login).catch((e: unknown) => e);
    expect(odd).toBeInstanceOf(TransportOpenError);
    expect((odd as TransportOpenError).code).toBe("refused");
  });

  it("electron transport validates synchronously before touching the bridge", async () => {
    const bridge = fakeBridge();
    const t = createElectronTransport(bridge.net);
    expect(() => t.send("h9", "AL")).toThrow(RangeError);
    expect(() => t.send("h1", "")).toThrow(RangeError);
    expect(() => t.send("h1", "a\0b")).toThrow(RangeError);
    expect(() => t.send("h1", "x".repeat(8193))).toThrow(RangeError);
    t.close("zz");
    const rejected = await t
      .open("h9", login)
      .catch((e: unknown) => e as TransportOpenError);
    expect((rejected as TransportOpenError).code).toBe("invalid");
    const bad = await t
      .open("h1", { host: "", port: 1, role: "login" })
      .catch((e: unknown) => e as TransportOpenError);
    expect((bad as TransportOpenError).code).toBe("invalid");
    expect(bridge.calls).toEqual([]);
    t.send("h1", "AL");
    t.close("h1");
    expect(bridge.calls).toEqual(["send h1 AL", "close h1"]);
  });
});
