import { describe, expect, it } from "vitest";

import { registerBridgeHandlers } from "../../src/main/bridgeHandlers";
import { SecretsError } from "../../src/main/secrets";
import type { IpcMainLike } from "../../src/main/sessionHost";
import { StoreError } from "../../src/main/store";
import { IPC } from "../../src/shared/ipc";

const WINDOW_ID = 3;

function setup() {
  const handlers = new Map<
    string,
    (e: { senderId: number }, ...a: unknown[]) => unknown
  >();
  const listeners = new Map<
    string,
    (e: { senderId: number }, ...a: unknown[]) => void
  >();
  const ipc: IpcMainLike = {
    handle: (c, fn) => void handlers.set(c, fn),
    on: (c, fn) => void listeners.set(c, fn),
    removeHandler: (c) => void handlers.delete(c),
    removeAllListeners: (c) => void listeners.delete(c),
  };
  const titles: unknown[] = [];
  const flashes: unknown[] = [];
  const store = {
    get: async (key: unknown) => {
      if (key === "settings") return { v: 1 };
      throw new StoreError("invalidKey");
    },
    set: async (key: unknown) => {
      if (key === "big") throw new StoreError("tooLarge");
      if (key === "boom") throw new Error("inesperado");
    },
  };
  const secrets = {
    get: async (key: unknown) => {
      if (key === "bad") throw new SecretsError("invalidKey");
      return key === "dctest1" ? "pw" : undefined;
    },
    set: async (key: unknown) => {
      if (key === "off") throw new SecretsError("unavailable");
    },
    delete: async (key: unknown) => {
      if (key === "bad") throw new SecretsError("invalidKey");
    },
  };
  const off = registerBridgeHandlers({
    ipc,
    windowId: WINDOW_ID,
    store,
    secrets,
    windowApi: {
      setTitle: (t) => void titles.push(t),
      flashFrame: (o) => void flashes.push(o),
    },
  });
  const invoke = (channel: string, senderId: number, ...args: unknown[]) =>
    handlers.get(channel)?.({ senderId }, ...args);
  return { handlers, listeners, off, invoke, titles, flashes };
}

describe("bridge handlers", () => {
  it("bridge handlers reject a foreign sender with forbidden", async () => {
    const { invoke, listeners, titles, flashes } = setup();
    for (const [channel, args] of [
      [IPC.storeGet, ["settings"]],
      [IPC.storeSet, ["settings", 1]],
      [IPC.secretsGet, ["dctest1"]],
      [IPC.secretsSet, ["dctest1", "x"]],
      [IPC.secretsDelete, ["dctest1"]],
    ] as const) {
      expect(await invoke(channel, 99, ...args), channel).toEqual({
        ok: false,
        code: "forbidden",
      });
    }
    listeners.get(IPC.windowSetTitle)?.({ senderId: 99 }, "x");
    listeners.get(IPC.windowFlashFrame)?.({ senderId: 99 }, true);
    expect(titles).toEqual([]);
    expect(flashes).toEqual([]);
  });

  it("bridge handlers answer ok and error shapes", async () => {
    const { invoke, listeners, titles, flashes } = setup();
    expect(await invoke(IPC.storeGet, WINDOW_ID, "settings")).toEqual({
      ok: true,
      value: { v: 1 },
    });
    expect(await invoke(IPC.storeGet, WINDOW_ID, "nope")).toEqual({
      ok: false,
      code: "invalidKey",
    });
    expect(await invoke(IPC.storeSet, WINDOW_ID, "settings", 1)).toEqual({
      ok: true,
    });
    expect(await invoke(IPC.storeSet, WINDOW_ID, "big", 1)).toEqual({
      ok: false,
      code: "tooLarge",
    });
    // Un error inesperado nunca se lanza hacia el renderer.
    expect(await invoke(IPC.storeSet, WINDOW_ID, "boom", 1)).toEqual({
      ok: false,
      code: "invalid",
    });
    expect(await invoke(IPC.secretsGet, WINDOW_ID, "dctest1")).toEqual({
      ok: true,
      value: "pw",
    });
    expect(await invoke(IPC.secretsGet, WINDOW_ID, "otro")).toEqual({
      ok: true,
      value: undefined,
    });
    expect(await invoke(IPC.secretsGet, WINDOW_ID, "bad")).toEqual({
      ok: false,
      code: "invalidKey",
    });
    expect(await invoke(IPC.secretsSet, WINDOW_ID, "off", "x")).toEqual({
      ok: false,
      code: "unavailable",
    });
    expect(await invoke(IPC.secretsDelete, WINDOW_ID, "bad")).toEqual({
      ok: false,
      code: "invalidKey",
    });
    expect(await invoke(IPC.secretsDelete, WINDOW_ID, "dctest1")).toEqual({
      ok: true,
    });
    listeners.get(IPC.windowSetTitle)?.({ senderId: WINDOW_ID }, "t");
    listeners.get(IPC.windowFlashFrame)?.({ senderId: WINDOW_ID }, true);
    expect(titles).toEqual(["t"]);
    expect(flashes).toEqual([true]);
  });

  it("bridge handlers unregister everything", () => {
    const { handlers, listeners, off } = setup();
    expect(handlers.size).toBe(5);
    expect(listeners.size).toBe(2);
    off();
    expect(handlers.size).toBe(0);
    expect(listeners.size).toBe(0);
  });
});
