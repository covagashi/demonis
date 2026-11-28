// @vitest-environment jsdom
import {
  EMPTY_STATS_SHEET,
  type SessionState,
  type StatsState,
} from "@dc/game-core";
import {
  act,
  cleanup,
  fireEvent,
  renderHook,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ActiveBanner } from "../../../src/renderer/hud/ActiveHud";
import { setMapFlag, useMapFlag } from "../../../src/renderer/hud/flagStore";
import {
  fakeServices,
  fakeSource,
  renderShell,
  stateWith,
} from "../shell/harness";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  setMapFlag("main", null);
});

function stats(msPerHp: number, since: number): StatsState {
  return {
    xp: { current: 0, min: 0, max: 100 },
    hp: { current: 10, max: 100 },
    energy: { current: 0, max: 0 },
    ap: 6,
    mp: 3,
    range: 0,
    regen: { msPerHp, since },
    ...EMPTY_STATS_SHEET,
  };
}

function world(extra: Partial<SessionState> = {}): SessionState {
  return stateWith(
    "world",
    {},
    {
      character: { id: 1, name: "Dcuno", classId: 1, level: 1 } as never,
      ...extra,
    },
  );
}

const hp = () =>
  Number(
    screen.getByRole("meter", { name: /vida/i }).getAttribute("aria-valuenow"),
  );

describe("ActiveBanner", () => {
  it("ActiveBanner: hp advances with timers and no new packets", async () => {
    let clock = 1000;
    const source = fakeSource(world({ stats: stats(250, 1000) }));
    await renderShell(source, fakeServices(), <div />, {
      hudBottom: <ActiveBanner lang={{}} now={() => clock} />,
    });
    expect(hp()).toBe(10);
    for (let i = 0; i < 8; i++) {
      clock += 250;
      await act(async () => {
        vi.advanceTimersByTime(250);
      });
    }
    // Ocho ticks de 250 ms sentado: +8 PV sin ningún paquete nuevo (con 1000 ms serían +2).
    expect(hp()).toBe(18);
  });

  it("ActiveBanner: page is kept per session in fight", async () => {
    const fight = {
      phase: "active",
      spectator: false,
      fighters: new Map(),
      turnOrder: [],
      challenges: [],
      options: {},
      turn: null,
      controlledId: null,
    } as never;
    const source = fakeSource(world({ fight }));
    await renderShell(source, fakeServices(), <div />, {
      hudBottom: <ActiveBanner lang={{}} />,
    });
    const prevDisabled = () =>
      screen
        .getByRole("button", { name: "Página anterior" })
        .getAttribute("aria-disabled");
    expect(prevDisabled()).toBe("true");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Página siguiente" }));
    });
    expect(prevDisabled()).toBeNull();
    await act(async () => {
      source.set({ ...world({ fight }), sessionId: "h2" });
    });
    expect(prevDisabled()).toBe("true");
    await act(async () => {
      source.set(world({ fight }));
    });
    expect(prevDisabled()).toBeNull();
  });

  it("ActiveBanner: the IC compass sets the minimap flag and IC| clears it", async () => {
    const source = fakeSource(world());
    await renderShell(source, fakeServices(), <div />, {
      hudBottom: <ActiveBanner lang={{}} />,
    });
    const flag = renderHook(() => useMapFlag("main"));
    expect(flag.result.current).toBeNull();
    const base = world();
    await act(async () => {
      source.set({ ...base, chat: { ...base.chat, compass: { x: 3, y: 4 } } });
    });
    expect(flag.result.current).toEqual({ x: 3, y: 4 });
    // La última gana: un enlace del chat pisa la brújula y la brújula nueva pisa al enlace.
    act(() => setMapFlag("main", { x: 9, y: 9 }));
    expect(flag.result.current).toEqual({ x: 9, y: 9 });
    await act(async () => {
      source.set({ ...base, chat: { ...base.chat, compass: { x: 5, y: 6 } } });
    });
    expect(flag.result.current).toEqual({ x: 5, y: 6 });
    await act(async () => {
      source.set(base);
    });
    expect(flag.result.current).toBeNull();
  });
});
