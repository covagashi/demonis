import { createInitialState, type SessionState } from "@dc/game-core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { FightsWindow } from "../../src/panels/fights";

function withFights(): SessionState {
  const base = createInitialState("s1");
  const scene = base.world.mapScene;
  return {
    ...base,
    phase: "world",
    world: {
      ...base.world,
      mapScene: {
        ...scene,
        fightFlags: new Map([
          [
            3,
            {
              fightId: 3,
              type: 4,
              sides: [
                { id: 38, cell: 200, teamType: 0, alignment: -1 },
                { id: -1, cell: 230, teamType: 1, alignment: -1 },
              ],
            },
          ],
        ]),
        fightList: [
          {
            id: 3,
            startedAt: null,
            teams: [
              { type: 0, alignment: null, count: 1 },
              { type: 1, alignment: 0, count: 2 },
            ],
          },
        ],
        fightDetails: new Map([
          [
            3,
            [
              [{ name: "Dcuno", level: 200 }],
              [
                { name: "31", level: 4 },
                { name: "Tofu", level: 2 },
              ],
            ],
          ],
        ]),
      },
    },
  };
}

describe("FightsWindow", () => {
  it("FightsWindow lists, spectates and joins only the players side", () => {
    const onIntent = vi.fn(() => ({ ok: true }) as const);
    render(
      <WindowManager store={memoryStore()}>
        <FightsWindow
          state={withFights()}
          lang={{ monsters: { M: { "31": { n: "Jalató" } } } }}
          onIntent={onIntent}
          onClose={vi.fn()}
        />
      </WindowManager>,
    );
    expect(onIntent).toHaveBeenCalledWith({ type: "listFights" });
    expect(screen.getByText("Dcuno")).toBeTruthy();
    // `fD` manda el id de plantilla de los monstruos: se traduce con el lang.
    expect(screen.getByText(/Jalató/u)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Unirse" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Unirse" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "joinFight",
      fightId: 3,
      leaderId: 38,
    });
    fireEvent.click(screen.getByRole("button", { name: "Espectar" }));
    expect(onIntent).toHaveBeenCalledWith({ type: "joinFight", fightId: 3 });
    fireEvent.click(screen.getByRole("button", { name: "Ver luchadores" }));
    expect(onIntent).toHaveBeenCalledWith({ type: "fightDetails", fightId: 3 });
  });

  it("sprint 53 (H82): shows the elapsed time of a started fight from the server clock", () => {
    vi.useFakeTimers();
    try {
      const base = withFights();
      const state: SessionState = {
        ...base,
        world: {
          ...base.world,
          // BT - reloj: el servidor va 5000 ms por delante del reloj local.
          serverTime: { offsetMs: 5000, requestedAt: null },
          mapScene: {
            ...base.world.mapScene,
            fightList: [
              {
                id: 3,
                startedAt: 1_000_000,
                teams: [
                  { type: 0, alignment: null, count: 1 },
                  { type: 1, alignment: 0, count: 2 },
                ],
              },
            ],
          },
        },
      };
      // Hora del servidor = 1 000 000 + 125 000 => 02:05 de pelea.
      vi.setSystemTime(1_120_000);
      render(
        <WindowManager store={memoryStore()}>
          <FightsWindow
            state={state}
            lang={{}}
            onIntent={vi.fn(() => ({ ok: true }) as const)}
            onClose={vi.fn()}
          />
        </WindowManager>,
      );
      expect(screen.getByText(/Empezada · 02:05/u)).toBeTruthy();
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(screen.getByText(/Empezada · 02:06/u)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});
