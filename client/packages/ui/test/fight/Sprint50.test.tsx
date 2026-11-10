import type { FighterInfo, TimelineRow } from "@dc/game-core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { FighterInfoWindow } from "../../src/fight/FighterInfoWindow";
import { ChallengeList } from "../../src/fight/PlacementBar";
import { TurnTimeline } from "../../src/fight/TurnTimeline";

function wrap(node: ReactElement) {
  return render(<WindowManager store={memoryStore()}>{node}</WindowManager>);
}

const CHALLENGE = {
  type: 3,
  targetId: -1,
  xpBonus: 30,
  dropBonus: 25,
  status: "running" as const,
};

describe("sprint 50: retos (T2, FightChallengeViewer)", () => {
  it("opens the challenge sheet with objective, bonus and «Ver el objetivo», which closes it", () => {
    const onShowTarget = vi.fn();
    render(
      <ChallengeList
        challenges={[CHALLENGE]}
        challengeInfo={() => ({
          name: "Elegido Voluntario",
          objective: "Matar Piou Rojo (Niv. 3) el primero.",
          icon: "icons/challenges/4.svg",
        })}
        onShowTarget={onShowTarget}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Elegido Voluntario" }));
    const sheet = screen.getByRole("region", { name: "Reto actual" });
    expect(
      within(sheet).getByText("Matar Piou Rojo (Niv. 3) el primero."),
    ).toBeTruthy();
    expect(within(sheet).getByText("+30 %")).toBeTruthy();
    expect(within(sheet).getByText("+25 %")).toBeTruthy();
    expect(within(sheet).getByText("Reto en curso")).toBeTruthy();
    fireEvent.click(
      within(sheet).getByRole("button", { name: "Ver el objetivo" }),
    );
    expect(onShowTarget).toHaveBeenCalledWith(3);
    expect(screen.queryByRole("region", { name: "Reto actual" })).toBeNull();
  });

  it("hides «Ver el objetivo» without a target or once the challenge is over", () => {
    const { rerender } = render(
      <ChallengeList
        challenges={[{ ...CHALLENGE, targetId: null }]}
        onShowTarget={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "#3" }));
    expect(
      screen.queryByRole("button", { name: "Ver el objetivo" }),
    ).toBeNull();
    rerender(
      <ChallengeList
        challenges={[{ ...CHALLENGE, status: "ko" }]}
        onShowTarget={() => {}}
      />,
    );
    expect(screen.getByText("Reto fallido")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Ver el objetivo" }),
    ).toBeNull();
  });
});

const INFO: FighterInfo = {
  id: -1,
  name: "Piou Rojo",
  level: 3,
  team: 1,
  hp: 14,
  hpMax: 20,
  ap: 4,
  mp: 2,
  resists: [0, 5, -10, 29, 0],
  dodge: { ap: 3, mp: 4 },
  states: [{ id: 1, name: "Borracho", short: "Borracho" }],
  effects: [
    {
      spellId: 212,
      spellName: "Pression",
      text: "+2 PA",
      turns: { kind: "turns", turns: 2 },
      characteristic: 1,
      operator: "+",
    },
    {
      spellId: 212,
      spellName: "Pression",
      text: "Estado Borracho",
      turns: { kind: "infinite" },
      characteristic: 71,
      operator: "/",
    },
  ],
};

describe("sprint 50: ficha del luchador (T1, PlayerInfos)", () => {
  it("shows the effects with spell and turns, and the «Estados» switch", () => {
    const onClose = vi.fn();
    wrap(
      <FighterInfoWindow
        sessionId="s1"
        info={INFO}
        portrait={null}
        effectIcon={(c) => `icons/effects/${c}.svg`}
        onClose={onClose}
      />,
    );
    expect(screen.getByText("Efectos de Piou Rojo (Niv. 3)")).toBeTruthy();
    const effects = screen.getByRole("list", { name: "Efectos" });
    expect(within(effects).getByText("+2 PA")).toBeTruthy();
    expect(within(effects).getByText("2 turnos")).toBeTruthy();
    expect(within(effects).getByText("Infinito")).toBeTruthy();
    // Resistencias por defecto, con las esquivas.
    expect(screen.getByText("29 %")).toBeTruthy();
    expect(screen.getByText("Esquiva PM")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Estados (1)" }));
    expect(screen.getByText("Borracho", { selector: "span" })).toBeTruthy();
    expect(screen.queryByText("29 %")).toBeNull();
  });
});

const ROW: TimelineRow = {
  id: -1,
  name: "Piou Rojo",
  level: 3,
  team: 1,
  kind: "monster",
  gfxId: null,
  portraitPath: null,
  hp: 14,
  hpMax: 20,
  current: false,
  hidden: false,
  isPlayed: false,
  controllable: false,
};

describe("sprint 50: línea de turnos (T1)", () => {
  it("reports clicks and hover on a fighter", () => {
    const onSelect = vi.fn();
    const onHover = vi.fn();
    render(
      <TurnTimeline
        sessionId="s1"
        rows={[ROW]}
        turnStartedAt={null}
        turnDurationMs={null}
        onSelect={onSelect}
        onHover={onHover}
      />,
    );
    const card = screen.getByRole("button", { name: /Piou Rojo/ });
    fireEvent.pointerEnter(card);
    fireEvent.click(card);
    fireEvent.pointerLeave(card);
    expect(onSelect).toHaveBeenCalledWith(-1);
    expect(onHover.mock.calls).toEqual([[-1], [null]]);
  });
});
