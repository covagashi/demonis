// @vitest-environment jsdom
import { setLanguage } from "@dc/ui";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AssetsGate,
  needsAssetsScreen,
} from "../../../src/renderer/assets/AssetsGate";
import { AssetsScreen } from "../../../src/renderer/assets/AssetsScreen";
import {
  averageSpeed,
  formatBytes,
  formatEta,
  pushSample,
  trimLeft,
} from "../../../src/renderer/assets/format";
import {
  ASSET_DEMOS,
  type AssetsSource,
} from "../../../src/renderer/assets/source";
import type { AssetStatus } from "../../../src/shared/ipc";

const GB = 1024 ** 3;
const MB = 1024 ** 2;

beforeEach(() => setLanguage("es"));
afterEach(cleanup);

function status(over: Partial<AssetStatus> = {}): AssetStatus {
  const base = ASSET_DEMOS.downloading?.status;
  if (base === undefined) throw new Error("falta la demo");
  return { ...base, ...over };
}

const noop = (): void => undefined;
const screenProps = {
  speed: null,
  onPause: noop,
  onResume: noop,
  onRetry: noop,
  onDownload: noop,
};

describe("AssetsScreen", () => {
  it("AssetsScreen shows bytes and speed", () => {
    render(<AssetsScreen {...screenProps} status={status()} speed={14 * MB} />);
    const meter = screen.getByRole("meter");
    expect(meter.getAttribute("aria-valuetext")).toBe(
      "1,2 GB de 1,5 GB · 14 MB/s · quedan 22 s",
    );
    expect(screen.getByText("Recursos del juego")).toBeTruthy();
    expect(screen.getByText(/tile_00871\.webp$/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pausar" })).toBeTruthy();
    // Sin velocidad conocida solo se enseñan los bytes.
    cleanup();
    render(<AssetsScreen {...screenProps} status={status()} speed={null} />);
    expect(screen.getByRole("meter").getAttribute("aria-valuetext")).toBe(
      "1,2 GB de 1,5 GB",
    );
  });

  it("AssetsScreen pause and resume", async () => {
    let listener: (s: AssetStatus) => void = noop;
    const source: AssetsSource = {
      status: async () => status(),
      onProgress: (cb) => {
        listener = cb;
        return noop;
      },
      start: vi.fn(async () => undefined),
      pause: vi.fn(),
      retry: vi.fn(),
    };
    await act(async () => {
      render(<AssetsGate source={source} onDone={noop} />);
    });
    fireEvent.click(screen.getByRole("button", { name: "Pausar" }));
    expect(source.pause).toHaveBeenCalledTimes(1);
    await act(async () => listener(status({ state: "paused" })));
    expect(screen.getByText("Descarga en pausa")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reanudar" }));
    expect(source.start).toHaveBeenCalledTimes(1);
    await act(async () => listener(status()));
    expect(screen.getByRole("button", { name: "Pausar" })).toBeTruthy();
  });

  it("AssetsScreen noSpace message", () => {
    const noSpace = ASSET_DEMOS.noSpace?.status;
    if (noSpace === undefined) throw new Error("falta la demo");
    const onRetry = vi.fn();
    render(
      <AssetsScreen {...screenProps} status={noSpace} onRetry={onRetry} />,
    );
    // 2,5 GB pendientes + 10 % + 200 MB = 2,945 GB, que se enseña como «2,9 GB».
    expect(screen.getByRole("status").textContent).toBe(
      "Falta espacio: hacen falta 2,9 GB libres",
    );
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("AssetsScreen error shows the failed path and offers retry", () => {
    const error = ASSET_DEMOS.error?.status;
    if (error === undefined) throw new Error("falta la demo");
    render(<AssetsScreen {...screenProps} status={error} />);
    expect(screen.getByText("No se pudo descargar un recurso")).toBeTruthy();
    expect(screen.getByText(/anim_walk_0003\.webp$/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  });

  it("AssetsScreen appTooOld offers download only in notify mode", () => {
    const old = ASSET_DEMOS.appTooOld?.status;
    if (old === undefined) throw new Error("falta la demo");
    const onDownload = vi.fn();
    render(
      <AssetsScreen
        {...screenProps}
        status={old}
        updateMode="notify"
        onDownload={onDownload}
      />,
    );
    expect(
      screen.getByText("Hay que actualizar la aplicación primero"),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Descargar" }));
    expect(onDownload).toHaveBeenCalledTimes(1);
    cleanup();
    render(<AssetsScreen {...screenProps} status={old} updateMode="auto" />);
    expect(screen.queryByRole("button", { name: "Descargar" })).toBeNull();
  });

  it("AssetsGate goes on 600 ms after ready", async () => {
    vi.useFakeTimers();
    try {
      const onDone = vi.fn();
      let listener: (s: AssetStatus) => void = noop;
      const source: AssetsSource = {
        status: async () => status(),
        onProgress: (cb) => {
          listener = cb;
          return noop;
        },
        start: async () => undefined,
        pause: noop,
        retry: noop,
      };
      await act(async () => {
        render(<AssetsGate source={source} onDone={onDone} />);
      });
      await act(async () =>
        listener(status({ state: "ready", installedVersion: "abc" })),
      );
      expect(screen.getByText("Recursos listos")).toBeTruthy();
      act(() => vi.advanceTimersByTime(599));
      expect(onDone).not.toHaveBeenCalled();
      act(() => vi.advanceTimersByTime(1));
      expect(onDone).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("needsAssetsScreen only without an installed version", () => {
    expect(needsAssetsScreen(status())).toBe(true);
    expect(needsAssetsScreen(status({ installedVersion: "abc" }))).toBe(false);
    expect(
      needsAssetsScreen(status({ state: "ready", installedVersion: null })),
    ).toBe(false);
  });
});

describe("assets format", () => {
  it("formats sizes, eta and paths", () => {
    expect(formatBytes(1.2 * GB)).toBe("1,2 GB");
    expect(formatBytes(14 * MB)).toBe("14 MB");
    expect(formatBytes(512 * 1024)).toBe("512 KB");
    expect(formatBytes(0)).toBe("0 B");
    expect(formatEta(22)).toBe("22 s");
    expect(formatEta(61)).toBe("2 min");
    expect(formatEta(3601)).toBe("2 h");
    expect(trimLeft("a/b")).toBe("a/b");
    expect(trimLeft("x".repeat(80), 10)).toBe(`…${"x".repeat(9)}`);
  });

  it("averages the speed over the last 10 seconds", () => {
    let samples = pushSample([], { at: 0, bytes: 0 });
    expect(averageSpeed(samples)).toBeNull();
    samples = pushSample(samples, { at: 5000, bytes: 50 * MB });
    samples = pushSample(samples, { at: 12_000, bytes: 120 * MB });
    // La muestra de t=0 ya queda fuera de la ventana: (120 - 50) MB en 7 s.
    expect(samples).toHaveLength(2);
    expect(averageSpeed(samples)).toBe(10 * MB);
  });
});
