import { describe, expect, it } from "vitest";
import {
  selectCurrentJobSkills,
  selectObjectMenu,
} from "../../src/interactive/objectMenu";
import { selectMapGrid } from "../../src/state/selectors";
import type { SessionState } from "../../src/state/types";
import { enterWorld } from "../movement/harness";
import { LANG_ES } from "./langFixture";

const CELL = 297;

/** Sesión en el mapa 7411 con la celda `CELL` cambiada al objeto `gfx`. */
function stateWith(
  gfx: number,
  patch: Partial<SessionState> = {},
  level?: number,
): SessionState {
  const w = enterWorld({ mapId: 7411, ownCell: 311 });
  const s = w.session.getState();
  const map = selectMapGrid(s);
  if (map === null) throw new Error("sin rejilla");
  const cells = map.cells.map((c, i) =>
    i === CELL ? { ...c, layerObject2Num: gfx } : c,
  );
  const character = s.character;
  if (character === null) throw new Error("sin personaje");
  return {
    ...s,
    map: { ...map, cells },
    character: level === undefined ? character : { ...character, level },
    ...patch,
  };
}
const click = { shift: false, rightClick: false };

it("objectMenu: zaap 7411 shows Utiliser and Sauvegarder", () => {
  // Celda 297 real del mapa 7411: gfx 7000.
  const w = enterWorld({ mapId: 7411, ownCell: 311 });
  const real = w.session.getState();
  expect(selectMapGrid(real)?.cells[CELL]?.layerObject2Num).toBe(7000);
  expect(selectObjectMenu(real, LANG_ES, CELL, click)).toEqual({
    kind: "menu",
    title: "Zaap",
    entries: [
      { skillId: 114, label: "Utilizar", enabled: true },
      { skillId: 44, label: "Guardar la posición", enabled: true },
    ],
  });
});

it("objectMenu: job skill disabled without tool", () => {
  const m = selectObjectMenu(stateWith(7003), LANG_ES, CELL, click);
  expect(m).toEqual({
    kind: "menu",
    title: "Sierra",
    entries: [
      {
        skillId: 101,
        label: "Serrar",
        enabled: false,
        reasonKey: "skill.disabled.job",
      },
    ],
  });
  expect(selectCurrentJobSkills(stateWith(7003)).size).toBe(0);
});

it("objectMenu: shift uses first enabled except 44", () => {
  const s = stateWith(7000);
  expect(
    selectObjectMenu(s, LANG_ES, CELL, { shift: true, rightClick: false }),
  ).toEqual({ kind: "direct", skillId: 114 });
  expect(
    selectObjectMenu(s, LANG_ES, CELL, { shift: false, rightClick: true }),
  ).toEqual({ kind: "direct", skillId: 114 });
  // Solo la 44 habilitada: no hay atajo, abre el menú.
  expect(
    selectObjectMenu(stateWith(9999), LANG_ES, CELL, {
      shift: true,
      rightClick: false,
    }).kind,
  ).toBe("menu");
});

it("objectMenu: resource always opens menu", () => {
  const m = selectObjectMenu(stateWith(7500), LANG_ES, CELL, {
    shift: true,
    rightClick: true,
  });
  expect(m.kind).toBe("menu");
});

it("objectMenu: unknown gfx falls back to cell", () => {
  expect(selectObjectMenu(stateWith(1234), LANG_ES, CELL, click)).toEqual({
    kind: "cell",
  });
  // Tipo sin menú (7 está en la lista; 8 no existe): gfx sin IO también es celda.
  expect(selectObjectMenu(stateWith(0), LANG_ES, CELL, click)).toEqual({
    kind: "cell",
  });
  // Restricción 0x100 y pelea.
  const s = stateWith(7000);
  const restricted = {
    ...s,
    character: { ...(s.character as object), restrictions: 0x100 },
  } as SessionState;
  expect(selectObjectMenu(restricted, LANG_ES, CELL, click)).toEqual({
    kind: "cell",
  });
  const fighting = stateWith(7000, {
    fight: {} as SessionState["fight"],
  });
  expect(selectObjectMenu(fighting, LANG_ES, CELL, click)).toEqual({
    kind: "cell",
  });
});

it("objectMenu: house chest park deferred to sprint 24", () => {
  for (const gfx of [6700, 7350, 6763]) {
    expect(selectObjectMenu(stateWith(gfx), LANG_ES, CELL, click)).toEqual({
      kind: "later",
      sprint: 24,
    });
  }
});
