// @vitest-environment jsdom
import type { FightResult, SessionState } from "@dc/game-core";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { FightPanels } from "../../../src/renderer/fight/FightPanels";
import {
  openFightResult,
  resetFightResultPanels,
} from "../../../src/renderer/fight/resultStore";
import {
  resetFightSettings,
  setFightSettings,
} from "../../../src/renderer/hud/fightSettings";
import { AppShell } from "../../../src/renderer/shell/AppShell";
import { fakeServices, fakeSource, stateWith } from "../shell/harness";

afterEach(() => {
  cleanup();
  resetFightResultPanels();
  resetFightSettings();
});

const me = { id: 1, name: "Dcuno", classId: 1, level: 1 } as never;

const result: FightResult = {
  durationMs: 65_000,
  stars: null,
  initiatorId: 1,
  type: 0,
  lines: [
    {
      kind: "xp",
      result: 2,
      id: 1,
      name: "Dcuno",
      level: 5,
      bonus: 0,
      dead: false,
      xpMin: 0,
      xp: 150,
      xpMax: 300,
      xpWon: 50,
      xpGuild: 0,
      xpMount: 0,
      drops: [{ templateId: 7, quantity: 2, rarity: null }],
      kamas: 12,
    },
  ],
};

function world(extra: Partial<SessionState> = {}): SessionState {
  return stateWith("world", {}, { character: me, ...extra });
}

async function mount(initial: SessionState) {
  const source = fakeSource(initial);
  render(
    <AppShell
      source={source}
      services={fakeServices()}
      world={<div />}
      hudWindows={<FightPanels lang={{}} />}
      fixedScale
    />,
  );
  await act(async () => {});
  return source;
}

describe("FightPanels", () => {
  it("DuelHost: accept and refuse send intents with the other player id", async () => {
    const actors = new Map([
      [
        7,
        { id: 7, kind: "player", wire: { type: "player", name: "Bellatix" } },
      ],
    ]);
    const source = await mount(
      world({ duel: { from: 7, to: 1 }, actors: actors as never }),
    );
    expect(screen.getByText("Bellatix te desafía")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));
    fireEvent.click(screen.getByRole("button", { name: "Rechazar" }));
    expect(source.intents).toEqual([
      { type: "acceptChallenge", playerId: 7 },
      { type: "refuseChallenge", playerId: 7 },
    ]);
  });

  it("DuelHost: the challenger can only cancel", async () => {
    const actors = new Map([
      [
        7,
        { id: 7, kind: "player", wire: { type: "player", name: "Bellatix" } },
      ],
    ]);
    const source = await mount(
      world({ duel: { from: 1, to: 7 }, actors: actors as never }),
    );
    expect(screen.getByText("Has desafiado a Bellatix")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(source.intents).toEqual([{ type: "refuseChallenge", playerId: 7 }]);
  });

  it("FightResultHost: opens on GE by resultMode and reopens from the chat link", async () => {
    setFightSettings({ resultMode: "compact" });
    const source = await mount(world());
    expect(screen.queryByText(/Victoria/)).toBeNull();
    await act(async () => {
      source.set(world({ lastFightResult: result }));
    });
    // Compacto: la ventana de 392 x 82 con el título del propio.
    expect(
      screen.getByRole("region", { name: "Victoria · Dcuno" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Resultado completo" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText(/Combate ganado en 01:05/)).toBeTruthy();
    fireEvent.click(
      screen.getAllByRole("button", { name: "Cerrar" }).at(-1) as HTMLElement,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    // El enlace del chat lo reabre con el modo de los ajustes.
    await act(async () => {
      openFightResult("main", "full");
    });
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("FightOptionsButton: creatures checkbox changes the setting", async () => {
    await mount(world({ fight: { phase: "placement" } as never }));
    fireEvent.click(
      screen.getByRole("button", { name: "Opciones del combate" }),
    );
    const box = screen.getByRole("checkbox", { name: "Modo criaturas" });
    expect(box.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(box);
    expect(
      screen
        .getByRole("checkbox", { name: "Modo criaturas" })
        .getAttribute("aria-checked"),
    ).toBe("true");
  });
});
