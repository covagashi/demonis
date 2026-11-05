// @vitest-environment jsdom
/**
 * Revisión final del sprint 30: el ciclo día/noche no manda `BD` al cambiar a un héroe sin `BT`
 * si otra sesión ya trajo la hora del servidor (sprint 19: el cambio de héroe no envía nada).
 */

import { createInitialState, type SessionState } from "@dc/game-core";
import type { WorldView } from "@dc/world";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useDaylight } from "../../../src/renderer/world/useDaylight";

function outdoorState(id: string, offsetMs: number | null): SessionState {
  const base = createInitialState(id);
  return {
    ...base,
    map: { id: 7411, outdoor: true } as never,
    world: { ...base.world, serverTime: { offsetMs, requestedAt: null } },
  };
}

describe("useDaylight", () => {
  it("daylight reuses the server time of another session instead of sending BD", () => {
    const view = { setDaylight: vi.fn() } as unknown as WorldView;
    const requestServerTime = vi.fn();
    const props = {
      view,
      now: () => 1_000,
      enabled: true,
      requestServerTime,
      state: outdoorState("h1", 5_000),
    };
    const { rerender } = renderHook((p: typeof props) => useDaylight(p), {
      initialProps: props,
    });
    expect(requestServerTime).not.toHaveBeenCalled();
    // `h2` visible, aún sin `BT`: usa la hora de `h1` y no pide nada.
    rerender({ ...props, state: outdoorState("h2", null) });
    expect(requestServerTime).not.toHaveBeenCalled();
    expect(view.setDaylight).toHaveBeenCalled();
  });

  it("daylight asks the server time indoors too, so a hero switch finds it", () => {
    const view = { setDaylight: vi.fn() } as unknown as WorldView;
    const requestServerTime = vi.fn();
    const indoor = outdoorState("h1", null);
    renderHook(() =>
      useDaylight({
        view,
        now: () => 1_000,
        enabled: true,
        requestServerTime,
        state: { ...indoor, map: { id: 10298, outdoor: false } as never },
      }),
    );
    expect(requestServerTime).toHaveBeenCalledTimes(1);
  });

  it("daylight asks again when the session reaches the world after its map", () => {
    const view = { setDaylight: vi.fn() } as unknown as WorldView;
    const requestServerTime = vi.fn();
    const world = outdoorState("h1", null);
    const props = {
      view,
      now: () => 1_000,
      enabled: true,
      requestServerTime,
      state: { ...world, phase: "entering" } as SessionState,
    };
    const { rerender } = renderHook((p: typeof props) => useDaylight(p), {
      initialProps: props,
    });
    rerender({ ...props, state: { ...world, phase: "world" } });
    expect(requestServerTime).toHaveBeenCalledTimes(2);
  });

  it("daylight never asks the server time because of a hero switch", () => {
    const view = { setDaylight: vi.fn() } as unknown as WorldView;
    const requestServerTime = vi.fn();
    const props = {
      view,
      now: () => 1_000,
      enabled: true,
      requestServerTime,
      state: outdoorState("h1", null),
    };
    const { rerender } = renderHook((p: typeof props) => useDaylight(p), {
      initialProps: props,
    });
    expect(requestServerTime).toHaveBeenCalledTimes(1);
    rerender({ ...props, state: outdoorState("h2", null) });
    rerender({ ...props, state: outdoorState("h1", null) });
    expect(requestServerTime).toHaveBeenCalledTimes(1);
    // Un cambio de mapa de la sesión visible sí la pide.
    rerender({
      ...props,
      state: {
        ...outdoorState("h1", null),
        map: { id: 7412, outdoor: true } as never,
      },
    });
    expect(requestServerTime).toHaveBeenCalledTimes(2);
  });

  it("daylight asks the server time when no session has it", () => {
    const view = { setDaylight: vi.fn() } as unknown as WorldView;
    const requestServerTime = vi.fn();
    renderHook(() =>
      useDaylight({
        view,
        now: () => 1_000,
        enabled: true,
        requestServerTime,
        state: outdoorState("h1", null),
      }),
    );
    expect(requestServerTime).toHaveBeenCalledTimes(1);
  });
});
