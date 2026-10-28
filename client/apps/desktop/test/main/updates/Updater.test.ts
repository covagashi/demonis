import { createFakeClock } from "@dc/game-core";
import { describe, expect, it, vi } from "vitest";
import {
  type AutoUpdaterLike,
  CHECK_INTERVAL_MS,
  createUpdater,
  downloadKey,
  FIRST_CHECK_MS,
  type UpdaterOptions,
} from "../../../src/main/updates/Updater";
import { registerUpdatesHandlers } from "../../../src/main/updates/updatesHandlers";
import type { UpdateMode } from "../../../src/shared/ipc";
import { IPC } from "../../../src/shared/ipc";

class FakeAutoUpdater implements AutoUpdaterLike {
  autoDownload = false;
  autoInstallOnAppQuit = false;
  feed: string | null = null;
  checks = 0;
  downloads = 0;
  installs = 0;
  checkError: Error | null = null;
  private handlers = new Map<string, Array<(...args: never[]) => void>>();
  setFeedURL(o: { provider: "generic"; url: string }): void {
    this.feed = o.url;
  }
  on(event: string, listener: (...args: never[]) => void): this {
    const list = this.handlers.get(event) ?? [];
    list.push(listener);
    this.handlers.set(event, list);
    return this;
  }
  emit(event: string, ...args: unknown[]): void {
    for (const h of this.handlers.get(event) ?? []) {
      (h as (...a: unknown[]) => void)(...args);
    }
  }
  async checkForUpdates(): Promise<null> {
    this.checks++;
    if (this.checkError !== null) throw this.checkError;
    return null;
  }
  async downloadUpdate(): Promise<void> {
    this.downloads++;
  }
  quitAndInstall(): void {
    this.installs++;
  }
}

const BASE = "https://updates.example.test";

function setup(over: Partial<UpdaterOptions> & { mode?: UpdateMode } = {}) {
  const au = new FakeAutoUpdater();
  const clock = createFakeClock();
  const opened: string[] = [];
  const logs: string[] = [];
  let sessions = 0;
  const updater = createUpdater({
    autoUpdater: au,
    clock,
    sessionsConnected: () => sessions,
    mode: "auto",
    baseUrl: BASE,
    platform: "linux",
    arch: "x64",
    packageType: "appimage",
    openExternal: (url) => {
      opened.push(url);
    },
    fetchJson: async () => ({
      version: "1.2.3",
      files: {
        "win32-x64": "Demonis-Setup-1.2.3.exe",
        "darwin-x64": "Demonis-1.2.3-x64.dmg",
        "darwin-arm64": "Demonis-1.2.3-arm64.dmg",
        "linux-x64-appimage": "Demonis-1.2.3-x86_64.AppImage",
        "linux-x64-deb": "demonis_1.2.3_amd64.deb",
      },
    }),
    log: (event) => logs.push(event),
    ...over,
  });
  return {
    au,
    clock,
    updater,
    opened,
    logs,
    setSessions: (n: number) => {
      sessions = n;
    },
  };
}

describe("Updater", () => {
  it("updater checks after 30s and every 6h", async () => {
    const { au, clock, updater } = setup();
    updater.start();
    clock.advance(FIRST_CHECK_MS - 1);
    expect(au.checks).toBe(0);
    clock.advance(1);
    await Promise.resolve();
    await Promise.resolve();
    expect(au.checks).toBe(1);
    clock.advance(CHECK_INTERVAL_MS - 1);
    expect(au.checks).toBe(1);
    clock.advance(1);
    await Promise.resolve();
    await Promise.resolve();
    expect(au.checks).toBe(2);
    clock.advance(CHECK_INTERVAL_MS);
    await Promise.resolve();
    await Promise.resolve();
    expect(au.checks).toBe(3);
    updater.dispose();
    expect(clock.pending()).toBe(0);
  });

  it("auto mode downloads and installs on quit", () => {
    const { au } = setup({ mode: "auto" });
    expect(au.autoDownload).toBe(true);
    expect(au.autoInstallOnAppQuit).toBe(true);
  });

  it("updater never restarts by itself", async () => {
    const { au, clock, updater } = setup();
    updater.start();
    clock.advance(FIRST_CHECK_MS);
    au.emit("update-available", { version: "1.2.3" });
    au.emit("download-progress", { percent: 50 });
    au.emit("update-downloaded", { version: "1.2.3" });
    clock.advance(CHECK_INTERVAL_MS * 3);
    await Promise.resolve();
    expect(updater.status().state).toBe("ready");
    expect(au.installs).toBe(0);
  });

  it("restartNow requires renderer call", () => {
    const { au, updater } = setup();
    // Antes de la descarga no hace nada.
    updater.restartNow();
    expect(au.installs).toBe(0);
    au.emit("update-downloaded", { version: "1.2.3" });
    expect(au.installs).toBe(0);
    updater.restartNow();
    expect(au.installs).toBe(1);
  });

  it("restartNow with connected sessions needs them all confirmed", () => {
    const { au, updater, setSessions, logs } = setup();
    au.emit("update-downloaded", { version: "1.2.3" });
    setSessions(2);
    const seen: number[] = [];
    updater.onStatus((s) => seen.push(s.sessionsConnected));
    // Sin confirmación (o con menos sesiones de las que hay) no se reinicia.
    updater.restartNow();
    updater.restartNow(1);
    expect(au.installs).toBe(0);
    expect(logs).toContain("restart-needs-confirmation");
    expect(seen).toEqual([2, 2]);
    updater.restartNow(2);
    expect(au.installs).toBe(1);
  });

  it("restartNow is ignored in notify mode", () => {
    const { au, updater } = setup({ mode: "notify" });
    au.emit("update-available", { version: "1.2.3" });
    au.emit("update-downloaded", { version: "1.2.3" });
    updater.restartNow();
    expect(au.installs).toBe(0);
    expect(updater.status().state).toBe("available");
  });

  it("notify mode never downloads", async () => {
    const { au, clock, updater } = setup({ mode: "notify" });
    expect(au.autoDownload).toBe(false);
    expect(au.autoInstallOnAppQuit).toBe(false);
    updater.start();
    clock.advance(FIRST_CHECK_MS);
    await Promise.resolve();
    au.emit("update-available", { version: "1.2.3" });
    au.emit("download-progress", { percent: 10 });
    expect(updater.status()).toMatchObject({
      state: "available",
      mode: "notify",
      version: "1.2.3",
      progress: null,
    });
    expect(au.downloads).toBe(0);
  });

  it("openDownload only opens urls under base", async () => {
    const hostile = [
      "https://evil.example/x.AppImage",
      "../x.AppImage",
      "//evil.example/app/x",
      "http://updates.example.test/app/x",
      "javascript:alert(1)",
      "file:///etc/passwd",
    ];
    for (const file of hostile) {
      const { updater, opened } = setup({
        mode: "notify",
        fetchJson: async () => ({ files: { "linux-x64-appimage": file } }),
      });
      await updater.openDownload();
      expect(opened, file).toEqual([]);
    }
    const ok = setup({ mode: "notify" });
    await ok.updater.openDownload();
    expect(ok.opened).toEqual([`${BASE}/app/Demonis-1.2.3-x86_64.AppImage`]);

    // http solo para localhost.
    const local = setup({
      mode: "notify",
      baseUrl: "http://127.0.0.1:8080",
    });
    await local.updater.openDownload();
    expect(local.opened).toEqual([
      "http://127.0.0.1:8080/app/Demonis-1.2.3-x86_64.AppImage",
    ]);
    const remoteHttp = setup({
      mode: "notify",
      baseUrl: "http://example.test",
    });
    await remoteHttp.updater.openDownload();
    expect(remoteHttp.opened).toEqual([]);

    // En auto no abre nada; en tests solo registra.
    const auto = setup({ mode: "auto" });
    await auto.updater.openDownload();
    expect(auto.opened).toEqual([]);
    const test = setup({ mode: "notify", testEnv: true });
    await test.updater.openDownload();
    expect(test.opened).toEqual([]);
    expect(test.logs).toContain("open-download");
  });

  it("openDownload picks platform arch and package type", async () => {
    const cases: Array<[NodeJS.Platform, string, string | undefined, string]> =
      [
        ["win32", "x64", "nsis", "Demonis-Setup-1.2.3.exe"],
        ["darwin", "x64", "mac", "Demonis-1.2.3-x64.dmg"],
        ["darwin", "arm64", "mac", "Demonis-1.2.3-arm64.dmg"],
        ["linux", "x64", "appimage", "Demonis-1.2.3-x86_64.AppImage"],
        ["linux", "x64", "deb", "demonis_1.2.3_amd64.deb"],
        ["linux", "x64", undefined, "Demonis-1.2.3-x86_64.AppImage"],
      ];
    for (const [platform, arch, packageType, file] of cases) {
      const { updater, opened } = setup({
        mode: "notify",
        platform,
        arch,
        packageType,
      });
      await updater.openDownload();
      expect(opened, `${platform}-${arch}-${packageType}`).toEqual([
        `${BASE}/app/${file}`,
      ]);
    }
    expect(downloadKey("darwin", "ia32", "mac")).toBeNull();
    expect(downloadKey("freebsd", "x64", undefined)).toBeNull();
  });

  it("updater reports connected sessions count", () => {
    const { updater, setSessions, au } = setup();
    expect(updater.status().sessionsConnected).toBe(0);
    setSessions(3);
    expect(updater.status().sessionsConnected).toBe(3);
    const seen: number[] = [];
    updater.onStatus((s) => seen.push(s.sessionsConnected));
    au.emit("update-downloaded", { version: "1.2.3" });
    expect(seen).toEqual([3]);
  });

  it("updater disabled in dev", async () => {
    const { au, clock, updater } = setup({ mode: "disabled" });
    updater.start();
    clock.advance(CHECK_INTERVAL_MS * 2);
    await Promise.resolve();
    expect(au.checks).toBe(0);
    expect(updater.status()).toMatchObject({
      state: "disabled",
      mode: "disabled",
    });
    updater.restartNow();
    await updater.openDownload();
    expect(au.installs).toBe(0);
    expect(clock.pending()).toBe(0);
  });

  it("updater without a valid base url is disabled", () => {
    const { updater } = setup({ baseUrl: null });
    expect(updater.status().mode).toBe("disabled");
  });

  it("later silences the notice until the next check", async () => {
    const { au, updater } = setup();
    au.emit("update-downloaded", { version: "1.2.3" });
    updater.later();
    expect(updater.status().dismissed).toBe(true);
    expect(updater.status().state).toBe("ready");
  });

  it("updater records errors as short codes only", async () => {
    const { au, updater, logs } = setup();
    au.checkError = Object.assign(new Error("fail at /home/user/secret"), {
      code: "ERR_UPDATER_X",
    });
    await updater.checkNow();
    expect(updater.status()).toMatchObject({
      state: "error",
      errorCode: "ERR_UPDATER_X",
    });
    expect(logs).toContain("check-failed");
    au.emit("error", new Error("with /home/user path"));
    expect(updater.status().errorCode).toBe("unknown");
  });

  it("updater sets the feed url when overridden", () => {
    const { au } = setup({
      baseUrl: "http://127.0.0.1:9000",
      overrideFeed: true,
    });
    expect(au.feed).toBe("http://127.0.0.1:9000/app");
  });

  it("updates handlers reject other senders", async () => {
    const { updater, au } = setup();
    const handlers = new Map<string, (e: { senderId: number }) => unknown>();
    const listeners = new Map<string, (e: { senderId: number }) => void>();
    const removed: string[] = [];
    const unregister = registerUpdatesHandlers({
      ipc: {
        handle: (c, fn) => void handlers.set(c, fn as never),
        on: (c, fn) => void listeners.set(c, fn as never),
        removeHandler: (c) => void removed.push(c),
        removeAllListeners: (c) => void removed.push(c),
      },
      windowId: 7,
      updater,
    });
    expect(handlers.get(IPC.updatesStatus)?.({ senderId: 1 })).toEqual({
      ok: false,
      code: "forbidden",
    });
    expect(handlers.get(IPC.updatesStatus)?.({ senderId: 7 })).toMatchObject({
      ok: true,
      value: { mode: "auto" },
    });
    au.emit("update-downloaded", { version: "1.2.3" });
    listeners.get(IPC.updatesRestartNow)?.({ senderId: 1 });
    expect(au.installs).toBe(0);
    // Argumentos de forma incorrecta se ignoran.
    const restart = listeners.get(IPC.updatesRestartNow) as (
      e: { senderId: number },
      ...args: unknown[]
    ) => void;
    restart({ senderId: 7 }, "3");
    restart({ senderId: 7 }, -1);
    restart({ senderId: 7 }, 1.5);
    restart({ senderId: 7 }, 0, 0);
    expect(au.installs).toBe(0);
    expect(
      (
        handlers.get(IPC.updatesStatus) as (
          e: { senderId: number },
          ...args: unknown[]
        ) => unknown
      )({ senderId: 7 }, "x"),
    ).toEqual({ ok: false, code: "invalid" });
    restart({ senderId: 7 });
    expect(au.installs).toBe(1);
    unregister();
    expect(removed.length).toBe(4);
    vi.restoreAllMocks();
  });
});
