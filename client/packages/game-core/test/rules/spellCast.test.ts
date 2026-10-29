import { describe, expect, it } from "vitest";
import type { LangData } from "../../src/lang/types";
import {
  checkSpellCast,
  effectivePoMax,
  type PathMap,
  type SpellCastInput,
  spellCooldown,
  spellGrade,
} from "../../src/rules";
import type { SpellCastState } from "../../src/state/fight";
import { cellsOf } from "./mapFixtures";

const map: PathMap = { width: 15, cellCount: 479, cells: cellsOf(10000) };

/** Grado del lang: índices 2 PA, 3-4 PO, 7 línea, 8 LdV, 9 libre, 10 PO mod., 12-14 límites, 15 zonas. */
function row(o: {
  ap: number;
  poMin: number;
  poMax: number;
  line?: boolean;
  los?: boolean;
  free?: boolean;
  mod?: boolean;
  perTurn?: number;
  perTarget?: number;
  interval?: number;
  zones?: string;
  req?: number[];
  forb?: number[];
}): unknown[] {
  return [
    [],
    [],
    o.ap,
    o.poMin,
    o.poMax,
    40,
    100,
    o.line ?? false,
    o.los ?? false,
    o.free ?? false,
    o.mod ?? false,
    0,
    o.perTurn ?? 0,
    o.perTarget ?? 0,
    o.interval ?? 0,
    o.zones ?? "Pa",
    o.req ?? [],
    o.forb ?? [],
    1,
  ];
}

const lang: LangData = {
  spells: {
    S: {
      "141": {
        l1: row({ ap: 5, poMin: 1, poMax: 2, los: true, zones: "PaPa" }),
      },
      "161": { l1: row({ ap: 4, poMin: 1, poMax: 7, los: true, mod: true }) },
      "92": { l1: row({ ap: 4, poMin: 1, poMax: 6, line: true, los: true }) },
      "142": { l1: row({ ap: 6, poMin: 1, poMax: 2, free: true }) },
      "145": { l1: row({ ap: 5, poMin: 0, poMax: 0, zones: "XbXbXb" }) },
      "200": {
        l1: row({
          ap: 2,
          poMin: 0,
          poMax: 10,
          perTurn: 2,
          perTarget: 1,
          interval: 3,
          req: [10],
          forb: [20],
        }),
      },
    },
  },
};

function input(
  spellId: number,
  cell: number,
  over: Partial<SpellCastInput> = {},
): SpellCastInput {
  return {
    map,
    spellId,
    grade: spellGrade(lang, spellId, 1),
    isMyTurn: true,
    casterCell: 270,
    cell,
    ap: 6,
    poBonus: 0,
    occupied: new Set([270]),
    targetFighterId: null,
    states: new Set(),
    casts: null,
    ...over,
  };
}

const reason = (i: SpellCastInput): string | true => {
  const r = checkSpellCast(i);
  return r.ok ? true : r.reason;
};

const casts = (o: Partial<SpellCastState>): SpellCastState => ({
  perTurn: new Map(),
  perTarget: new Map(),
  cooldowns: new Map(),
  lastCast: new Map(),
  ownTurns: 5,
  ...o,
});

describe("spellGrade", () => {
  it("spellGrade: reads lang indexes", () => {
    expect(spellGrade(lang, 141, 1)).toEqual({
      ap: 5,
      poMin: 1,
      poMax: 2,
      lineOnly: false,
      diagonal: false,
      needLos: true,
      freeCell: false,
      poModifiable: false,
      perTurn: 0,
      perTarget: 0,
      interval: 0,
      zones: [
        { shape: "P", size: 0 },
        { shape: "P", size: 0 },
      ],
      requiredStates: [],
      forbiddenStates: [],
      minLevel: 1,
    });
    expect(spellGrade(lang, 145, 1)?.zones).toEqual([
      { shape: "X", size: 1 },
      { shape: "X", size: 1 },
      { shape: "X", size: 1 },
    ]);
    expect(spellGrade(lang, 200, 1)).toMatchObject({
      perTurn: 2,
      perTarget: 1,
      interval: 3,
      requiredStates: [10],
      forbiddenStates: [20],
    });
    expect(spellGrade(lang, 141, 2)).toBeNull();
    expect(spellGrade(lang, 999, 1)).toBeNull();
    expect(spellGrade({}, 141, 1)).toBeNull();
  });
});

describe("checkSpellCast", () => {
  it("checkSpellCast: table", () => {
    const rows: [string, SpellCastInput, string | true][] = [
      ["161 354", input(161, 354), true],
      ["161 371", input(161, 371), "los"],
      ["161 375", input(161, 375), "los"],
      ["161 po-7 255", input(161, 255, { poBonus: -7 }), true],
      ["161 po-7 298", input(161, 298, { poBonus: -7 }), true],
      ["161 po-7 312", input(161, 312, { poBonus: -7 }), "range"],
      ["92 354", input(92, 354), true],
      ["92 368", input(92, 368), "range"],
      ["92 375", input(92, 375), "los"],
      ["92 229", input(92, 229), "line"],
      ["141 284", input(141, 284), true],
      ["141 4 PA", input(141, 284, { ap: 4 }), "ap"],
      [
        "142 luchador",
        input(142, 284, { occupied: new Set([270, 284]), targetFighterId: 7 }),
        "freeCell",
      ],
      ["145 270", input(145, 270), true],
      ["141 270", input(141, 270), "range"],
      ["no es mi turno", input(141, 284, { isMyTurn: false }), "notMyTurn"],
      ["hechizo desconocido", input(999, 284), "unknownSpell"],
      ["celda fuera", input(141, 9999), "cell"],
      ["celda negativa", input(141, -1), "cell"],
    ];
    for (const [name, i, expected] of rows) {
      expect(reason(i), name).toBe(expected);
    }
  });

  it("checkSpellCast: server rule when PO bonus pushes max below min", () => {
    // 7 - 7 = 0 <= poMin 1 -> 2: alcance [1, 2] (el Flash daría [1, 1]).
    expect(effectivePoMax(1, 7, true, -7)).toBe(2);
    expect(effectivePoMax(1, 7, true, 3)).toBe(10);
    expect(effectivePoMax(1, 7, false, -7)).toBe(7);
    expect(effectivePoMax(3, 2, false, 0)).toBe(3);
    expect(reason(input(161, 298, { poBonus: -7 }))).toBe(true);
  });

  it("checkSpellCast: states and order", () => {
    const base = (states: number[]) =>
      input(200, 284, { states: new Set(states) });
    expect(reason(base([]))).toBe("state");
    expect(reason(base([10]))).toBe(true);
    expect(reason(base([10, 20]))).toBe("state");
    expect(reason({ ...base([]), ap: 1 })).toBe("ap");
  });

  it("checkSpellCast: per turn and per target limits", () => {
    const i = (c: SpellCastState, target: number | null = 9) =>
      input(200, 284, {
        states: new Set([10]),
        casts: c,
        targetFighterId: target,
      });
    expect(reason(i(casts({ perTurn: new Map([[200, 1]]) })))).toBe(true);
    expect(reason(i(casts({ perTurn: new Map([[200, 2]]) })))).toBe("perTurn");
    const t = casts({ perTarget: new Map([["200:9", 1]]) });
    expect(reason(i(t))).toBe("perTarget");
    expect(reason(i(t, 8))).toBe(true);
    expect(reason(i(t, null))).toBe(true);
    // intervalo 3, lanzado en el turno propio 5, ahora ownTurns 5: faltan 3
    expect(reason(i(casts({ lastCast: new Map([[200, 5]]) })))).toBe(
      "cooldown",
    );
    expect(reason(i(casts({ lastCast: new Map([[200, 2]]) })))).toBe(true);
    expect(reason(i(casts({ cooldowns: new Map([[200, 1]]) })))).toBe(
      "cooldown",
    );
    // cooldown va antes que perTurn
    expect(
      reason(
        i(
          casts({
            perTurn: new Map([[200, 2]]),
            cooldowns: new Map([[200, 1]]),
          }),
        ),
      ),
    ).toBe("cooldown");
  });

  it("checkSpellCast: freeCell and walkable are Flash rules", () => {
    expect(reason(input(142, 284, { targetFighterId: 3 }))).toBe("freeCell");
    expect(reason(input(142, 284))).toBe(true);
    const cells = map.cells.map((c, k) =>
      k === 284 ? { ...c, movement: 0 } : c,
    );
    const m0: PathMap = { ...map, cells };
    // 142 pide celda libre y movement 0 no lo es
    expect(reason(input(142, 284, { map: m0 }))).toBe("freeCell");
    // 145 no pide LdV: movement 0 no es caminable (la celda 284 queda a d=1 > poMax 0,
    // así que se prueba con un hechizo a medida)
    const grade = spellGrade(lang, 142, 1);
    expect(grade).not.toBeNull();
    const noFree = { ...(grade as NonNullable<typeof grade>), freeCell: false };
    expect(reason(input(142, 284, { map: m0, grade: noFree }))).toBe(
      "walkable",
    );
  });
});

describe("spellCooldown", () => {
  it("spellCooldown: section 6 example", () => {
    expect(spellCooldown(null, 1, 2)).toBe(0);
    const c = casts({ lastCast: new Map([[1, 3]]), ownTurns: 3 });
    expect(spellCooldown(c, 1, 2)).toBe(2);
    expect(spellCooldown({ ...c, ownTurns: 4 }, 1, 2)).toBe(1);
    expect(spellCooldown({ ...c, ownTurns: 5 }, 1, 2)).toBe(0);
    expect(spellCooldown(c, 1, 0)).toBe(0);
    expect(spellCooldown(c, 2, 5)).toBe(0);
    expect(spellCooldown(casts({ cooldowns: new Map([[1, 4]]) }), 1, 2)).toBe(
      4,
    );
  });
});
