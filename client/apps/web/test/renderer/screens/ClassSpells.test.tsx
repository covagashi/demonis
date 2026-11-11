// @vitest-environment jsdom
import type { LangData } from "@dc/game-core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";

import {
  ClassSpellSheet,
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

afterEach(cleanup);

/** Rejilla y ficha con la elección compartida, como en `CharacterCreateScreen`. */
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
      <ClassSpellSheet state={state} />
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

  it("shows the compact level 1 sheet of the chosen spell", () => {
    render(<ClassSpells lang={LANG} classId={8} assetsBaseUrl="" />);
    expect(screen.getByText("Hechizos de la clase (2)")).toBeTruthy();
    // El primero está elegido de entrada; sin selector de nivel.
    expect(
      screen
        .getByRole("button", { name: "Presión" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.getByText("Daños de tierra.")).toBeTruthy();
    // Coste y alcance del nivel 1; sin efectos ni selector de nivel en el resumen.
    expect(screen.getByText(/4 PA/)).toBeTruthy();
    expect(screen.queryByText("Daños: 9 a 11 (fuego)")).toBeNull();
    expect(screen.queryByRole("group", { name: /nivel/i })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Salto" }));
    expect(screen.getByText("Un salto.")).toBeTruthy();
    expect(screen.queryByText("Daños de tierra.")).toBeNull();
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
    expect(screen.getByText("Un salto.")).toBeTruthy();
  });
});
