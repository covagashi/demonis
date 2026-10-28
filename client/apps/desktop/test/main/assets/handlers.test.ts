import { describe, expect, it } from "vitest";

import { registerAssetsHandlers } from "../../../src/main/assets/assetsHandlers";
import type { AssetsController } from "../../../src/main/assets/Downloader";
import type { IpcMainLike } from "../../../src/main/sessionHost";
import { type AssetStatus, IPC } from "../../../src/shared/ipc";

const WINDOW_ID = 4;
const STATUS: AssetStatus = {
  state: "downloading",
  installedVersion: null,
  targetVersion: "0123456789ab",
  pendingApply: false,
  progress: {
    doneFiles: 1,
    totalFiles: 2,
    doneBytes: 3,
    totalBytes: 9,
    currentPath: "a.json",
  },
  errorPath: null,
  detail: null,
  minApp: null,
};

function setup(apply: "applied" | "none" | "busy" | "failed" = "applied") {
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
  const calls: string[] = [];
  let push: ((s: AssetStatus) => void) | null = null;
  const controller: AssetsController = {
    status: async () => STATUS,
    onProgress: (cb) => {
      push = cb;
      return () => {
        push = null;
      };
    },
    start: async () => void calls.push("start"),
    pause: () => void calls.push("pause"),
    retry: () => void calls.push("retry"),
    apply: async () => apply,
  };
  const sent: unknown[] = [];
  let destroyed = false;
  const off = registerAssetsHandlers({
    ipc,
    windowId: WINDOW_ID,
    controller,
    target: {
      send: (channel, payload) => void sent.push([channel, payload]),
      isDestroyed: () => destroyed,
    },
  });
  return {
    handlers,
    listeners,
    calls,
    sent,
    off,
    invoke: (c: string, senderId: number, ...a: unknown[]) =>
      handlers.get(c)?.({ senderId }, ...a),
    emit: (s: AssetStatus) => push?.(s),
    destroy: () => {
      destroyed = true;
    },
  };
}

describe("assets handlers", () => {
  it("assets handlers reject a foreign sender with forbidden", async () => {
    const { invoke, listeners, calls } = setup();
    for (const c of [IPC.assetsStatus, IPC.assetsStart, IPC.assetsApply]) {
      expect(await invoke(c, 99), c).toEqual({ ok: false, code: "forbidden" });
    }
    listeners.get(IPC.assetsPause)?.({ senderId: 99 });
    listeners.get(IPC.assetsRetry)?.({ senderId: 99 });
    expect(calls).toEqual([]);
  });

  it("assets handlers reject unexpected arguments", async () => {
    const { invoke, listeners, calls } = setup();
    for (const c of [IPC.assetsStatus, IPC.assetsStart, IPC.assetsApply]) {
      expect(await invoke(c, WINDOW_ID, "x"), c).toEqual({
        ok: false,
        code: "invalid",
      });
    }
    listeners.get(IPC.assetsPause)?.({ senderId: WINDOW_ID }, "x");
    expect(calls).toEqual([]);
  });

  it("assets handlers answer status, start, pause, retry and apply", async () => {
    const { invoke, listeners, calls } = setup();
    expect(await invoke(IPC.assetsStatus, WINDOW_ID)).toEqual({
      ok: true,
      value: STATUS,
    });
    expect(await invoke(IPC.assetsStart, WINDOW_ID)).toEqual({ ok: true });
    listeners.get(IPC.assetsPause)?.({ senderId: WINDOW_ID });
    listeners.get(IPC.assetsRetry)?.({ senderId: WINDOW_ID });
    expect(calls).toEqual(["start", "pause", "retry"]);
    expect(await invoke(IPC.assetsApply, WINDOW_ID)).toEqual({ ok: true });
  });

  it("assets handlers map apply outcomes to codes", async () => {
    expect(await setup("busy").invoke(IPC.assetsApply, WINDOW_ID)).toEqual({
      ok: false,
      code: "busy",
    });
    expect(await setup("none").invoke(IPC.assetsApply, WINDOW_ID)).toEqual({
      ok: false,
      code: "nothingPending",
    });
    expect(await setup("failed").invoke(IPC.assetsApply, WINDOW_ID)).toEqual({
      ok: false,
      code: "failed",
    });
  });

  it("assets handlers forward progress and unregister cleanly", () => {
    const t = setup();
    t.emit(STATUS);
    expect(t.sent).toEqual([[IPC.assetsProgress, STATUS]]);
    t.destroy();
    t.emit(STATUS);
    expect(t.sent).toHaveLength(1);
    t.off();
    expect(t.handlers.size).toBe(0);
    expect(t.listeners.size).toBe(0);
    t.emit(STATUS);
    expect(t.sent).toHaveLength(1);
  });
});
