import * as core from "@dc/game-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  DEMO_FOLLOW_SNAPSHOT,
  DEMO_PLANNER_IDLE,
  DEMO_TEAM_PREFERENCES,
  FollowSection,
} from "../../src/heroes";

vi.mock("@dc/game-core", async (importOriginal) => {
  const actual = await importOriginal<typeof core>();
  return { ...actual, formationTarget: vi.fn(actual.formationTarget) };
});

describe("FollowSection", () => {
  it("FollowSection: formation buttons draw from formationTarget", () => {
    const onPreferencesChange = vi.fn();
    render(
      <FollowSection
        enabled
        defaultOpen
        preferences={DEMO_TEAM_PREFERENCES}
        onPreferencesChange={onPreferencesChange}
        follow={DEMO_FOLLOW_SNAPSHOT}
        planner={DEMO_PLANNER_IDLE}
      />,
    );
    const spy = vi.mocked(core.formationTarget);
    const cellsOf = (formation: string): number[] => {
      const button = document.querySelector(`[data-formation="${formation}"]`);
      if (button === null) throw new Error(`sin botón ${formation}`);
      return [...button.querySelectorAll("[data-cell]")].map((el) =>
        Number(el.getAttribute("data-cell")),
      );
    };
    for (const formation of ["compact", "circle", "spread", "line", "cross"]) {
      const calls = spy.mock.calls.filter(
        ([input]) => input.formation === formation,
      );
      // Siete seguidores, cada uno reservando el hueco del anterior.
      expect(calls).toHaveLength(7);
      const returned = spy.mock.results
        .filter((_, i) => spy.mock.calls[i]?.[0].formation === formation)
        .map((r) => r.value as number);
      const drawn = cellsOf(formation);
      expect(drawn.every((cell) => returned.includes(cell))).toBe(true);
    }
    // Mapa de 15x17 con el maestro en la 225 (`docs/heroes-formations.md` §5).
    expect(cellsOf("compact")).toEqual([240, 239, 210, 211, 254, 196, 226]);
    // La fila sigue detrás (−1,0): solo tres huecos caen dentro de la rejilla de 7×7.
    expect(cellsOf("line")).toEqual([210, 195, 180]);
    // La elegida lleva `aria-pressed`; pulsar otra cambia la preferencia.
    expect(
      screen
        .getByRole("button", { name: "Círculo" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Cruz" }));
    expect(onPreferencesChange).toHaveBeenCalledWith({
      ...DEMO_TEAM_PREFERENCES,
      follow: { ...DEMO_TEAM_PREFERENCES.follow, formation: "cross" },
    });
    expect(
      screen.getByText("Maestro efectivo: Mully (confirmado)"),
    ).toBeTruthy();
  });
});
