// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  type AutoFullscreenEnv,
  armFullscreenOnTouch,
  lockLandscape,
  shouldRequestFullscreen,
} from "../../../src/renderer/shell/fullscreen";

const base: AutoFullscreenEnv = {
  coarse: true,
  installed: false,
  fullscreen: false,
  available: true,
};

describe("shouldRequestFullscreen", () => {
  it("pide la pantalla completa en un táctil en el navegador", () => {
    expect(shouldRequestFullscreen(base)).toBe(true);
  });

  it("no la pide con ratón, en la app instalada, ya en pantalla completa ni en iPhone", () => {
    expect(shouldRequestFullscreen({ ...base, coarse: false })).toBe(false);
    expect(shouldRequestFullscreen({ ...base, installed: true })).toBe(false);
    expect(shouldRequestFullscreen({ ...base, fullscreen: true })).toBe(false);
    expect(shouldRequestFullscreen({ ...base, available: false })).toBe(false);
  });
});

function fakeWindow(opts: { coarse: boolean; lock?: () => Promise<void> }) {
  const target = new EventTarget();
  return Object.assign(target, {
    matchMedia: (q: string) => ({
      matches: q === "(pointer: coarse)" && opts.coarse,
    }),
    navigator: {},
    screen: { orientation: opts.lock ? { lock: opts.lock } : undefined },
  }) as unknown as Window;
}

function fakeDocument(request: () => Promise<void>): Document {
  return {
    fullscreenEnabled: true,
    fullscreenElement: null,
    documentElement: { requestFullscreen: request },
  } as unknown as Document;
}

afterEach(() => vi.restoreAllMocks());

describe("armFullscreenOnTouch", () => {
  it("pide la pantalla completa y bloquea en horizontal con el primer toque, una vez", async () => {
    const request = vi.fn(async () => {});
    const lock = vi.fn(async () => {});
    const win = fakeWindow({ coarse: true, lock });
    armFullscreenOnTouch(win, fakeDocument(request));
    win.dispatchEvent(new Event("pointerdown"));
    win.dispatchEvent(new Event("touchend"));
    await vi.waitFor(() => expect(lock).toHaveBeenCalledWith("landscape"));
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("con ratón no hace nada", () => {
    const request = vi.fn(async () => {});
    const win = fakeWindow({ coarse: false });
    armFullscreenOnTouch(win, fakeDocument(request));
    win.dispatchEvent(new Event("pointerdown"));
    expect(request).not.toHaveBeenCalled();
  });

  it("desarmado no pide nada", () => {
    const request = vi.fn(async () => {});
    const win = fakeWindow({ coarse: true });
    const disarm = armFullscreenOnTouch(win, fakeDocument(request));
    disarm();
    win.dispatchEvent(new Event("pointerdown"));
    expect(request).not.toHaveBeenCalled();
  });

  it("si la pantalla completa se rechaza, no bloquea la orientación", async () => {
    const request = vi.fn(async () => {
      throw new Error("denegado");
    });
    const lock = vi.fn(async () => {});
    const win = fakeWindow({ coarse: true, lock });
    armFullscreenOnTouch(win, fakeDocument(request));
    win.dispatchEvent(new Event("pointerdown"));
    await vi.waitFor(() => expect(request).toHaveBeenCalled());
    await Promise.resolve();
    expect(lock).not.toHaveBeenCalled();
  });
});

describe("lockLandscape", () => {
  it("no falla sin screen.orientation.lock ni si lock rechaza", async () => {
    await expect(
      lockLandscape(fakeWindow({ coarse: true })),
    ).resolves.toBeUndefined();
    const lock = vi.fn(async () => {
      throw new Error("no soportado");
    });
    await expect(
      lockLandscape(fakeWindow({ coarse: true, lock })),
    ).resolves.toBeUndefined();
    expect(lock).toHaveBeenCalled();
  });
});
