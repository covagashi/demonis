import { describe, expect, it } from "vitest";
import {
  selectCurrentJobSkills,
  selectObjectMenu,
} from "../../src/interactive/objectMenu";
import type { LangData } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import { selectMapGrid } from "../../src/state/selectors";
import type { SessionState } from "../../src/state/types";
import { feed } from "../helpers";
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

const withHouses = (lines: string[], gfx = 6700): SessionState =>
  feed(reduce, stateWith(gfx), lines);

const entry = (m: ReturnType<typeof selectObjectMenu>, id: number) =>
  m.kind === "menu" ? m.entries.find((e) => e.skillId === id) : undefined;

it("objectMenu: house door shows enter, hides owner skills, no shift shortcut", () => {
  const s = withHouses(["hP12|;1"]);
  const m = selectObjectMenu(s, LANG_ES, CELL, click);
  expect(m.kind).toBe("menu");
  expect(entry(m, 84)).toMatchObject({ label: "Entrar", enabled: true });
  expect(entry(m, 98)).toBeUndefined();
  const own = withHouses(["hP12|Dcuno;0", "hL+|12;1;0;0"]);
  const mine = selectObjectMenu(own, LANG_ES, CELL, click);
  expect(entry(mine, 98)).toMatchObject({ label: "Vender", enabled: true });
  expect(entry(mine, 84)?.enabled).toBe(true);
  expect(
    selectObjectMenu(own, LANG_ES, CELL, { shift: true, rightClick: false })
      .kind,
  ).toBe("menu");
});

it("objectMenu: buy is enabled only on a house for sale of another player", () => {
  const io = (LANG_ES.interactiveobjects as { IO: { g: object; d: object } })
    .IO;
  const lang = {
    ...LANG_ES,
    skills: {
      SK: {
        ...(LANG_ES.skills as { SK: object }).SK,
        "97": { c: "!O&S?V:-", d: "Comprar", io: 70, j: 1 },
      },
    },
    interactiveobjects: {
      IO: { ...io, d: { ...io.d, "70": { n: "Puerta", sk: [84, 97], t: 5 } } },
    },
  } as LangData;
  const sale = withHouses(["hP12|Otro;1"]);
  expect(entry(selectObjectMenu(sale, lang, CELL, click), 97)).toMatchObject({
    label: "Comprar",
    enabled: true,
  });
  const notSale = withHouses(["hP12|Otro;0"]);
  expect(entry(selectObjectMenu(notSale, lang, CELL, click), 97)?.enabled).toBe(
    false,
  );
});

it("objectMenu: chest owner is never set, as in the Flash", () => {
  // `Map.isMyHome` solo lo pone `hI`, que Demonis no manda (`DofusBattlefield.as:2570`).
  const base = stateWith(7350);
  const withHouse = feed(reduce, base, ["hP12|Dctest1;0", "hL+|12;0;0;0"]);
  const m = selectObjectMenu(withHouse, LANG_ES, CELL, click);
  expect(m.kind).toBe("menu");
  if (m.kind !== "menu") return;
  expect(m.entries.map((e) => [e.skillId, e.enabled])).toEqual([[104, true]]);
});

it("objectMenu: chest shows open", () => {
  const m = selectObjectMenu(stateWith(7350), LANG_ES, CELL, click);
  expect(m.kind).toBe("menu");
  expect(entry(m, 104)).toMatchObject({ label: "Abrir", enabled: true });
  expect(
    selectObjectMenu(stateWith(7350), LANG_ES, CELL, {
      shift: true,
      rightClick: false,
    }),
  ).toEqual({ kind: "direct", skillId: 104 });
});

it("objectMenu: park shows enter when public, mine or unknown", () => {
  const unknown = selectObjectMenu(stateWith(6763), LANG_ES, CELL, click);
  expect(entry(unknown, 175)).toMatchObject({
    label: "Acceder",
    enabled: true,
  });
  const base = stateWith(6763);
  const mapId = base.map?.id ?? 0;
  const park = (owner: number, price: number): SessionState => ({
    ...base,
    world: {
      ...base.world,
      park: {
        mapId,
        owner,
        price,
        size: 1,
        maxObjects: 1,
        guild: null,
        stable: [],
        paddock: [],
        saleDialog: null,
      },
    },
  });
  const pub = selectObjectMenu(park(-1, 0), LANG_ES, CELL, click);
  expect(entry(pub, 175)?.enabled).toBe(true);
  const priv = selectObjectMenu(park(77, 0), LANG_ES, CELL, click);
  expect(entry(priv, 175)?.enabled).toBe(false);
});

it("objectMenu: job skill enabled when learned, disabled otherwise", () => {
  const learned = feed(reduce, stateWith(7500), ["JS|2;6~1~10~0~1000"]);
  expect(selectCurrentJobSkills(learned).has(6)).toBe(true);
  expect(
    entry(selectObjectMenu(learned, LANG_ES, CELL, click), 6),
  ).toMatchObject({ label: "Talar", enabled: true });
  // Las skills salen solo de `JS` (el servidor las desbloquea por nivel, `JobConstant.java:516-577`):
  // 101 «Serrar» está en el `JS`; otra skill del mismo oficio que no esté no se habilita.
  const workshop = feed(reduce, stateWith(7003), [
    "JS|2;6~1~2~0~5950,101~2~0~0~50",
  ]);
  expect(selectCurrentJobSkills(workshop).has(101)).toBe(true);
  expect(
    entry(selectObjectMenu(workshop, LANG_ES, CELL, click), 101)?.enabled,
  ).toBe(true);
  const noSaw = feed(reduce, stateWith(7003), ["JS|2;6~1~10~0~1000"]);
  expect(selectCurrentJobSkills(noSaw).has(101)).toBe(false);
  expect(
    entry(selectObjectMenu(noSaw, LANG_ES, CELL, click), 101)?.enabled,
  ).toBe(false);
  const other = feed(reduce, stateWith(7500), ["JS|11;50~1~10~0~1000"]);
  expect(entry(selectObjectMenu(other, LANG_ES, CELL, click), 6)).toMatchObject(
    { enabled: false, reasonKey: "skill.disabled.job" },
  );
});

it("objectMenu: Entrar on a door sends GA500 and the KCK opens the pad", () => {
  const w = enterWorld({ mapId: 7411, ownCell: 311 });
  w.emit("hP12|;1");
  const s = w.session.getState();
  const grid = selectMapGrid(s);
  if (grid === null) throw new Error("sin rejilla");
  const door = {
    ...s,
    map: {
      ...grid,
      cells: grid.cells.map((c, i) =>
        i === CELL ? { ...c, layerObject2Num: 6700 } : c,
      ),
    },
  } as SessionState;
  const menu = selectObjectMenu(door, LANG_ES, CELL, click);
  if (menu.kind !== "menu") throw new Error("sin menú");
  const enter = menu.entries.find((e) => e.label === "Entrar");
  expect(enter?.enabled).toBe(true);
  expect(
    w.session.do({
      type: "useObject",
      cell: CELL,
      skillId: enter?.skillId ?? 0,
    }),
  ).toMatchObject({ ok: true });
  expect(w.sent().at(-1)).toBe("GA500297;84");
  expect(w.session.getState().world.lastSkill).toBe(84);
  w.emit("KCK0|8");
  expect(w.session.getState().world.codePad).toMatchObject({
    mode: "enter",
    digits: 8,
    target: "house",
  });
  // El `KCK` consume la skill y el `KV` cierra el teclado.
  expect(w.session.getState().world.lastSkill).toBeNull();
  w.emit("KV");
  expect(w.session.getState().world.codePad).toBeNull();
});

it("house sale dialog (hCK) consumes lastSkill", () => {
  const s = feed(
    reduce,
    { ...stateWith(6700), world: { ...stateWith(6700).world, lastSkill: 97 } },
    ["hCK12|1000", "hV"],
  );
  expect(s.world.houseDialog).toBeNull();
  expect(s.world.lastSkill).toBeNull();
});
