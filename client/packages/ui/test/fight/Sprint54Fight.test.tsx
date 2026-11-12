import type { PlacementView } from "@dc/game-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  FighterTooltip,
  FightHud,
  FightSquareButton,
  FightStatus,
} from "../../src/fight";
import { ContextHint } from "../../src/hud/ContextHint";

const VIEW: PlacementView = {
  myTeam: 0,
  cells: [[40, 41], [300]],
  free: [41],
  ready: new Set(),
  endsAt: 29_000,
  canReady: true,
  challenges: [],
};

describe("Combate del HUD flotante (sprint 54, T7)", () => {
  it("FightStatus: challenge chip with its bonus opens the sheet, and the played effects", () => {
    render(
      <FightStatus
        challenges={[
          {
            type: 4,
            targetId: null,
            xpBonus: 35,
            dropBonus: 35,
            status: "running",
          },
        ]}
        challengeInfo={() => ({ name: "Focus", objective: "Mata primero." })}
        effects={[{ label: "Potencia", turns: 2, positive: true }]}
      />,
    );
    const chip = screen.getByRole("button", { name: "Focus" });
    expect(chip.textContent).toContain("Reto: Focus");
    expect(chip.textContent).toContain("+35 % exp. y botín");
    fireEvent.click(chip);
    expect(screen.getByText("Mata primero.")).toBeTruthy();
    expect(
      screen.getByRole("list", { name: "Tus efectos activos" }),
    ).toBeTruthy();
  });

  it("FightStatus: nothing without challenges or effects", () => {
    const { container } = render(<FightStatus challenges={[]} effects={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it("FightSquareButton: pressed in accent, label on hover, inert when disabled", () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <FightSquareButton
        icon="tactic"
        label="Modo táctico"
        pressed
        onClick={onClick}
      />,
    );
    const button = screen.getByRole("button", { name: "Modo táctico" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(
      <FightSquareButton
        icon="party"
        label="Solo grupo"
        disabled
        onClick={onClick}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Solo grupo" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("FightHud: active fight puts «Abandonar» and the app buttons in the bottom left row", () => {
    const { container } = render(
      <FightHud
        sessionId="h1"
        phase="active"
        placement={null}
        timeline={null}
        centerText="¡Te toca!"
        options={<button type="button">Rejilla</button>}
        onLeave={() => {}}
        controls={{
          myTurn: true,
          passing: false,
          turnStartedAt: 0,
          turnDurationMs: 30_000,
          now: () => 7000,
          onPassTurn: () => {},
        }}
      />,
    );
    const row = container.querySelector('[data-fight="actions"]');
    expect(
      Array.from(row?.querySelectorAll("button") ?? []).map(
        (b) => b.textContent,
      ),
    ).toEqual(["Abandonar", "Rejilla"]);
    expect(screen.getByRole("status").textContent).toBe("¡Te toca!");
    expect(container.textContent).toContain("Tu turno · 23 s");
  });

  it("FightHud: placement shows «Listo» in green with «Colocación · N s» and the app buttons", () => {
    const { container } = render(
      <FightHud
        sessionId="h1"
        phase="placement"
        placement={{
          view: VIEW,
          duel: false,
          spectator: false,
          ready: false,
          waiting: false,
          now: () => 1000,
          onReady: () => {},
          onLeave: () => {},
          options: {
            state: {
              lock: false,
              partyOnly: false,
              help: false,
              spectators: true,
            },
            inParty: true,
            onToggle: () => {},
          },
        }}
        timeline={null}
        centerText={null}
        options={<button type="button">Rejilla</button>}
      />,
    );
    expect(container.textContent).toContain("Colocación · 28 s");
    const ready = screen.getByRole("button", { name: "Listo" });
    expect(ready.closest("[data-tone]")?.getAttribute("data-tone")).toBe(
      "ready",
    );
    const row = container.querySelector('[data-fight="actions"]');
    expect(
      Array.from(row?.querySelectorAll("button") ?? []).map(
        (b) => b.getAttribute("aria-label") ?? b.textContent,
      ),
    ).toEqual([
      "Abandonar",
      "Bloquear",
      "Solo grupo",
      "Pedir ayuda",
      "Espectadores",
      "Rejilla",
    ]);
    expect(
      screen
        .getByRole("button", { name: "Espectadores" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("FighterTooltip: docked card with the AP and MP pills and the dodge", () => {
    const { container } = render(
      <FighterTooltip
        sessionId="h1"
        data={{
          name: "Larva Azul",
          level: 1,
          hp: 10,
          hpMax: 10,
          ap: 4,
          mp: 2,
          resists: [1, 5, 5, -9, -9],
          dodge: { ap: 5, mp: 3 },
          states: [],
          effects: [],
          team: 1,
          ally: false,
        }}
      />,
    );
    const card = container.querySelector<HTMLElement>(
      '[data-fight="fighter-tooltip"]',
    );
    // Fija junto a la columna de botones: sin coordenadas en línea.
    expect(card?.getAttribute("style")).toBeNull();
    expect(card?.querySelector('[data-stat="ap"]')?.textContent).toBe("4 PA");
    expect(card?.querySelector('[data-stat="mp"]')?.textContent).toBe("2 PM");
    expect(card?.querySelector('[data-stat="dodge"]')?.textContent).toBe(
      "Esquiva PA 5 · Esquiva PM 3",
    );
    expect(
      card?.querySelector('[data-element="water"]')?.getAttribute("data-name"),
    ).toBe("Agua");
  });

  it("ContextHint: a ready-made fight hint with a key action", () => {
    const { container } = render(
      <ContextHint
        data={{
          title: "Colocación",
          details: ["Casilla azul libre"],
          actions: [
            { key: "click", label: "Colocarte aquí" },
            { key: "key", keyLabel: "F1", label: "Listo" },
          ],
        }}
        x={100}
        y={100}
      />,
    );
    const hint = container.querySelector('[data-hud="context-hint"]');
    expect(hint?.getAttribute("data-kind")).toBe("fight");
    expect(hint?.textContent).toContain("Casilla azul libre");
    expect(
      Array.from(hint?.querySelectorAll("kbd") ?? []).map((k) => k.textContent),
    ).toEqual(["Clic", "F1"]);
  });
});
