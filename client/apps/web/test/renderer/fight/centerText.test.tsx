// @vitest-environment jsdom
import type { FightState, SessionState } from "@dc/game-core";
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useCenterText } from "../../../src/renderer/fight/centerText";

const OWN = 38;

function state(over: Partial<FightState>): SessionState {
  return {
    sessionId: "h1",
    character: { id: OWN },
    fight: {
      fightKey: "h1:10000:1",
      phase: "placement",
      turnSerial: 0,
      turn: null,
      controlledId: null,
      ...over,
    },
  } as unknown as SessionState;
}

afterEach(() => {
  vi.useRealTimers();
});

describe("useCenterText (sprint 18, final review)", () => {
  it("start and my turn in one change are both shown, in order", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(
      ({ s }: { s: SessionState }) => useCenterText(s),
      { initialProps: { s: state({}) } },
    );
    expect(result.current).toBeNull();
    // `GS` y `GTS` del jugado en el mismo ms (`fight-duel.jsonl:272-278`): un solo cambio.
    rerender({
      s: state({
        phase: "active",
        turnSerial: 1,
        turn: {
          actorId: OWN,
          total: 1,
          startedAt: 0,
          durationMs: 30000,
          passive: false,
        },
      }),
    });
    expect(result.current?.text).toBe("¡Que empiece el combate!");
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(result.current?.text).toBe("¡Que empiece el combate!");
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current?.tone).toBe("mine");
    expect(result.current?.text).not.toBe("¡Que empiece el combate!");
    act(() => {
      vi.advanceTimersByTime(1199);
    });
    expect(result.current?.tone).toBe("mine");
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBeNull();
  });
});
