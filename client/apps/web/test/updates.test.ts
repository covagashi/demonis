import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CHECK_INTERVAL_MS,
  createUpdateWatcher,
  parseVersionInfo,
} from "../src/updates";

function fakeDoc() {
  const handlers: Array<() => void> = [];
  return {
    visibilityState: "visible",
    addEventListener: (_type: string, cb: () => void) => {
      handlers.push(cb);
    },
    show() {
      for (const h of handlers) h();
    },
  };
}

describe("updates: version.json", () => {
  it("parseVersionInfo exige un id de build", () => {
    expect(parseVersionInfo(null)).toBeNull();
    expect(parseVersionInfo({ version: "1.0.0" })).toBeNull();
    expect(parseVersionInfo({ build: "" })).toBeNull();
    expect(
      parseVersionInfo({ version: "1.0.0", build: "abc", commit: "1234567" }),
    ).toEqual({ version: "1.0.0", build: "abc", commit: "1234567" });
  });
});

describe("updates: aviso de versión nueva", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("comprueba al arrancar, cada 10 minutos y al volver a la pestaña", async () => {
    let served = "b1";
    const fetchInfo = vi.fn(async () => ({ build: served }));
    const doc = fakeDoc();
    const watcher = createUpdateWatcher({
      currentBuild: "b1",
      fetchInfo,
      doc,
      reload: vi.fn(),
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchInfo).toHaveBeenCalledTimes(1);
    expect(watcher.available()).toBe(false);

    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS);
    expect(fetchInfo).toHaveBeenCalledTimes(2);

    doc.show();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchInfo).toHaveBeenCalledTimes(3);
    expect(watcher.available()).toBe(false);

    const seen: boolean[] = [];
    watcher.subscribe((v) => seen.push(v));
    served = "b2";
    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS);
    expect(watcher.available()).toBe(true);
    expect(seen).toEqual([true]);

    // Con el aviso dado ya no se pregunta más.
    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS * 3);
    expect(fetchInfo).toHaveBeenCalledTimes(4);
    watcher.dispose();
  });

  it("no recarga solo y reload() recarga", async () => {
    const reload = vi.fn();
    const watcher = createUpdateWatcher({
      currentBuild: "b1",
      fetchInfo: async () => ({ build: "b2" }),
      doc: fakeDoc(),
      reload,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(watcher.available()).toBe(true);
    expect(reload).not.toHaveBeenCalled();
    watcher.reload();
    expect(reload).toHaveBeenCalledTimes(1);
    watcher.dispose();
  });

  it("un fallo de red o un JSON raro no avisan", async () => {
    const responses = [new Error("sin red"), { nada: true }, { build: "b1" }];
    const fetchInfo = vi.fn(async () => {
      const next = responses.shift();
      if (next instanceof Error) throw next;
      return next;
    });
    const watcher = createUpdateWatcher({
      currentBuild: "b1",
      fetchInfo,
      doc: fakeDoc(),
      reload: vi.fn(),
    });
    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS * 2);
    expect(fetchInfo).toHaveBeenCalledTimes(3);
    expect(watcher.available()).toBe(false);
    watcher.dispose();
  });

  it("con la pestaña oculta no pregunta al cambiar la visibilidad", async () => {
    const doc = fakeDoc();
    const fetchInfo = vi.fn(async () => ({ build: "b1" }));
    const watcher = createUpdateWatcher({
      currentBuild: "b1",
      fetchInfo,
      doc,
      reload: vi.fn(),
    });
    await vi.advanceTimersByTimeAsync(0);
    doc.visibilityState = "hidden";
    doc.show();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchInfo).toHaveBeenCalledTimes(1);
    watcher.dispose();
  });
});
