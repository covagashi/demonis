import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { FighterTooltip, type FighterTooltipData } from "../../src/fight";

const DATA: FighterTooltipData = {
  name: "Jalatín Blanco",
  level: 3,
  hp: 20,
  hpMax: 27,
  ap: 5,
  mp: 4,
  resists: [10, 0, -1, -12, 5],
  states: ["Pesado"],
  effects: [
    { label: "Babilla", turns: 1, positive: false },
    { label: "Bendición", turns: 3, positive: true },
  ],
  team: 1,
  ally: false,
};

describe("FighterTooltip", () => {
  it("FighterTooltip: resist colors", () => {
    const { container } = render(
      <FighterTooltip sessionId="h1" data={DATA} screen={{ x: 100, y: 80 }} />,
    );
    const signs = Array.from(
      container.querySelectorAll<HTMLElement>("[data-element]"),
    ).map((el) => [el.dataset.element, el.dataset.sign, el.textContent]);
    // D §3.18, como Demonis: positivas en rojo, negativas en verde.
    expect(signs).toEqual([
      ["neutral", "positive", "10 %"],
      ["earth", "zero", "0 %"],
      ["fire", "negative", "-1 %"],
      ["water", "negative", "-12 %"],
      ["air", "positive", "5 %"],
    ]);
    const card = container.querySelector('[data-fight="fighter-tooltip"]');
    expect(card?.textContent).toContain("Jalatín Blanco");
    expect(card?.textContent).toContain("Nivel 3 · enemigo");
    expect(card?.textContent).toContain("20 / 27 PV");
    expect(card?.textContent).toContain("5 PA");
    expect(card?.textContent).toContain("4 PM");
    expect(card?.textContent).toContain("Pesado");
    const chips = Array.from(container.querySelectorAll("[data-positive]"));
    expect(chips.map((c) => c.textContent)).toEqual(["Bendición · 3 t."]);
  });

  it("FighterTooltip: invisible fighter hides its life", () => {
    const { container } = render(
      <FighterTooltip
        sessionId="h1"
        data={{ ...DATA, hp: null, hpMax: null, resists: [] }}
        screen={{ x: 1250, y: 80 }}
      />,
    );
    expect(container.textContent).toContain("? PV");
    expect(container.querySelector("[data-element]")).toBeNull();
  });

  it("FighterTooltip: life bar by relation to the played team", () => {
    const side = (data: FighterTooltipData) => {
      const { container, unmount } = render(
        <FighterTooltip sessionId="h1" data={data} screen={{ x: 1, y: 1 }} />,
      );
      const el = container.querySelector<HTMLElement>(
        '[data-fight="fighter-tooltip"]',
      );
      const out = el?.dataset.side ?? null;
      unmount();
      return out;
    };
    expect(side({ ...DATA, team: 0, ally: true })).toBe("own");
    expect(side({ ...DATA, team: 1, ally: false })).toBe("rival");
    const { ally: _ally, ...spectator } = DATA;
    expect(side(spectator)).toBeNull();
  });
});
