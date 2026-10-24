import type { PrestigeState } from "@dc/game-core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { toRoman } from "../../src/format";
import { PrestigeWindow } from "../../src/panels/prestige";

const ZERO = {
  vitality: 0,
  attributes: 0,
  damage: 0,
  percentDamage: 0,
  resistancePercent: 0,
  range: 0,
};

/** Catálogo del docker local (`ZPR|C` real: rangos 1 a 4 y los demás derivados). */
const TIERS = [
  [100, 10, 0, 0, 0, 0],
  [150, 20, 0, 0, 0, 0],
  [200, 30, 5, 0, 0, 0],
  [250, 40, 5, 0, 0, 0],
  [300, 50, 10, 0, 0, 1],
  [350, 60, 10, 5, 0, 1],
  [400, 70, 15, 5, 2, 1],
  [450, 80, 15, 10, 2, 2],
  [500, 90, 20, 10, 4, 2],
  [600, 100, 25, 15, 5, 3],
].map(
  (
    [vitality, attributes, damage, percentDamage, resistancePercent, range],
    i,
  ) => ({
    rank: i + 1,
    required: 3_703_616_000 * (i + 1),
    bonus: {
      vitality: vitality ?? 0,
      attributes: attributes ?? 0,
      damage: damage ?? 0,
      percentDamage: percentDamage ?? 0,
      resistancePercent: resistancePercent ?? 0,
      range: range ?? 0,
    },
    cosmeticKey: "",
  }),
);

function makePrestige(over: Partial<PrestigeState> = {}): PrestigeState {
  return {
    rank: 3,
    max: 10,
    xp: 1_851_808_000,
    needed: 7_407_232_000,
    remaining: 5_555_424_000,
    percent: 2500,
    enabled: true,
    bonus: TIERS[2]?.bonus ?? ZERO,
    next: TIERS[3]?.bonus ?? ZERO,
    tiers: TIERS,
    ...over,
  };
}

function mount(
  prestige: PrestigeState | null,
  level: number | null = 200,
): void {
  render(
    <WindowManager store={memoryStore()}>
      <PrestigeWindow prestige={prestige} level={level} onClose={() => {}} />
    </WindowManager>,
  );
}

const card = (part: string): HTMLElement =>
  document.querySelector<HTMLElement>(`[data-part="${part}"]`) as HTMLElement;

describe("PrestigeWindow", () => {
  it("PrestigeWindow shows roman rank and percent", () => {
    mount(makePrestige());
    expect(toRoman(3)).toBe("III");
    expect(screen.getByRole("heading", { name: "Prestigio III" })).toBeTruthy();
    expect(screen.getByText("Rango 3 / 10")).toBeTruthy();
    expect(card("percent").textContent).toBe("25,00 %");
    expect(card("xp").textContent).toBe("1 851 808 000 / 7 407 232 000");
    expect(card("remaining").textContent).toBe("Faltan 5 555 424 000 XP");
    expect(screen.getAllByRole("button", { name: /^Rango / })).toHaveLength(10);
    // Bonus actual: lo que ya da el rango III.
    const current = within(card("current-bonus"));
    expect(current.getByText("Vitalidad").nextSibling?.textContent).toBe(
      "+200",
    );
  });

  it("PrestigeWindow selected medal shows tier bonus", () => {
    mount(makePrestige());
    // Por defecto, el siguiente rango (IV).
    expect(
      screen.getByRole("heading", { name: "Bonus del rango IV" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Rango VII" }));
    const tier = card("tier-bonus");
    expect(
      within(tier).getByRole("heading", { name: "Bonus del rango VII" }),
    ).toBeTruthy();
    const value = (label: string): string | null | undefined =>
      within(tier).getByText(label).nextSibling?.textContent;
    expect(value("Vitalidad")).toBe("+400");
    expect(value("Atributos")).toBe("+70");
    expect(value("Daños")).toBe("+15");
    expect(value("% daños")).toBe("+5 %");
    expect(value("% resistencias")).toBe("+2 %");
    expect(value("Alcance")).toBe("+1");
    expect(
      screen
        .getByRole("button", { name: "Rango VII" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("PrestigeWindow: loading, level below 200, max and disabled states", () => {
    const { unmount } = render(
      <WindowManager store={memoryStore()}>
        <PrestigeWindow prestige={null} level={200} onClose={() => {}} />
      </WindowManager>,
    );
    expect(screen.getByText("Cargando el Prestigio…")).toBeTruthy();
    unmount();

    mount(makePrestige({ rank: 0, bonus: ZERO, percent: 0 }), 150);
    expect(screen.getByText("Disponible a partir del nivel 200")).toBeTruthy();
    // El catálogo sigue visible.
    expect(card("tier-bonus")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Rango / })).toHaveLength(10);
  });

  it("PrestigeWindow: max rank fills the bar and disabled shows the band", () => {
    mount(makePrestige({ rank: 10, needed: 0, remaining: 0, percent: 10000 }));
    expect(screen.getByText("Prestigio máximo alcanzado")).toBeTruthy();
    expect(card("percent").textContent).toBe("100,00 %");
    expect(screen.queryByText(/^Faltan/)).toBeNull();
  });

  it("PrestigeWindow: disabled server shows the band", () => {
    mount(makePrestige({ enabled: false, bonus: ZERO }));
    expect(
      screen.getByText("El Prestigio está desactivado en este servidor"),
    ).toBeTruthy();
  });
});
