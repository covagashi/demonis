// @vitest-environment jsdom
import { type LangData, withModernSpells } from "@dc/game-core";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ClassSpellsGrid,
  classSpellsOf,
  useClassSpells,
} from "../../../src/renderer/screens/ClassSpells";

function level(ap: number, poMax: number, effects: unknown[]): unknown[] {
  return [
    effects,
    [],
    ap,
    1,
    poMax,
    30,
    100,
    false,
    true,
    false,
    true,
    0,
    0,
    2,
    0,
    "",
    [],
    [],
    1,
    false,
  ];
}

const LANG = {
  classes: { G: { "8": { s: [141, 142, 999] }, "9": { s: [142] } } },
  effects: { E: { "99": { d: "Daños: #1{~1~2 a }#2 (fuego)" } } },
  spells: {
    S: {
      "141": {
        n: "Presión",
        d: "Daños de tierra.",
        i: { up: 141 },
        l1: level(4, 7, [[99, 9, 11, null, 0, 0, "", "1d3+8"]]),
      },
      "142": {
        n: "Salto",
        d: "Un salto.",
        i: { up: 142 },
        l1: level(5, 5, []),
      },
    },
  },
} as unknown as LangData;

/** Catálogo moderno con 22 hechizos para la clase 21 (como `demonis/modern/spells.json`). */
const MODERN_IDS = Array.from({ length: 22 }, (_, i) => 21001 + i * 2);
const MODERN_LANG = withModernSpells(LANG, {
  schema: 1,
  classes: { "21": { assetKey: "roublard", spells: MODERN_IDS } },
  spells: Object.fromEntries(
    MODERN_IDS.map((id, i) => [
      String(id),
      {
        classId: 21,
        order: i,
        name: `Bomba ${i}`,
        description: "Una bomba.",
        icon: `demonis/modern/icons/roublard/b${i}.webp`,
        ranks: [
          {
            rank: 1,
            minLevel: 1,
            ap: 3,
            rangeMin: 1,
            rangeMax: 4,
            effects: [],
          },
        ],
      },
    ]),
  ),
});

afterEach(cleanup);

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  vi.useRealTimers();
});

/** Pasa el ratón por un icono y espera el retraso del aviso. */
async function hover(name: string): Promise<void> {
  const button = screen.getByRole("button", { name });
  fireEvent.pointerEnter(button, { pointerType: "mouse" });
  fireEvent.mouseEnter(button);
  fireEvent.mouseMove(button);
  await act(async () => {
    vi.advanceTimersByTime(300);
  });
}

/** Rejilla con la elección compartida, como en `CharacterCreateScreen`. */
function ClassSpells({
  lang,
  classId,
}: {
  lang: LangData;
  classId: number;
  assetsBaseUrl: string;
}): ReactElement {
  const state = useClassSpells(lang, classId, "");
  return (
    <>
      <ClassSpellsGrid state={state} />
    </>
  );
}

describe("ClassSpells (sprint 53, H77)", () => {
  it("lists the known spells of the class with name and icon frame", () => {
    expect(classSpellsOf(LANG, 8, "dca://assets/")).toEqual([
      { id: 141, name: "Presión", file: null, atlasIconId: 141 },
      { id: 142, name: "Salto", file: null, atlasIconId: 142 },
    ]);
    expect(classSpellsOf(LANG, 3, "dca://assets/")).toEqual([]);
  });

  it("modern classes take their spells from the Demonis catalog, not from lang.classes", () => {
    const spells = classSpellsOf(MODERN_LANG, 21, "dca://assets/");
    expect(spells).toHaveLength(22);
    expect(spells[0]).toEqual({
      id: 21001,
      name: "Bomba 0",
      file: "dca://assets/demonis/modern/icons/roublard/b0.webp",
      atlasIconId: null,
    });
    // Una clase moderna que el catálogo no trae sigue sin hechizos.
    expect(classSpellsOf(MODERN_LANG, 22, "")).toEqual([]);
  });

  it("shows the compact level 1 sheet of a spell as a floating tip, not in the page", async () => {
    render(<ClassSpells lang={LANG} classId={8} assetsBaseUrl="" />);
    expect(screen.getByText("Hechizos de la clase (2)")).toBeTruthy();
    // Sin pasar el ratón no hay ficha en la página.
    expect(screen.queryByText("Daños de tierra.")).toBeNull();
    await hover("Presión");
    expect(screen.getByText("Daños de tierra.")).toBeTruthy();
    // Sale en el aviso flotante (un portal), no dentro de la rejilla.
    expect(screen.getByTestId("create-spells").textContent).not.toContain(
      "Daños de tierra.",
    );
    // Coste y alcance del nivel 1; sin efectos ni selector de nivel en el resumen.
    expect(screen.getByText(/4 PA/)).toBeTruthy();
    expect(screen.queryByText("Daños: 9 a 11 (fuego)")).toBeNull();
    expect(screen.queryByRole("group", { name: /nivel/i })).toBeNull();
    // Pulsar el icono lo deja elegido.
    fireEvent.click(screen.getByRole("button", { name: "Salto" }));
    expect(
      screen
        .getByRole("button", { name: "Salto" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("goes back to the first spell when the class changes", () => {
    const { rerender } = render(
      <ClassSpells lang={LANG} classId={8} assetsBaseUrl="" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Salto" }));
    rerender(<ClassSpells lang={LANG} classId={9} assetsBaseUrl="" />);
    expect(screen.getByText("Hechizos de la clase (1)")).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Salto" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });
});
