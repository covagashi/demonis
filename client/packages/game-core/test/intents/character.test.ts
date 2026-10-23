import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import type { LangData } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

const BLOCKS = (intBase: number) =>
  Array.from({ length: 42 }, (_, i) =>
    i === 7 ? `${intBase},0,0,0,${intBase}` : "0,0,0,0,0",
  ).join("|");
const AS = (capital: number, spellPoints: number, intBase = 0) =>
  `As0,0,110|0|${capital}|${spellPoints}|0~0,0,1,0,0,0|50,50|10000,10000|0|100|${BLOCKS(intBase)}|`;

/** Grado del lang: índice 18 = nivel mínimo del personaje. */
const grade = (minLevel: number): unknown[] => [
  [],
  [],
  4,
  1,
  5,
  0,
  0,
  false,
  false,
  false,
  false,
  0,
  1,
  0,
  0,
  "",
  [],
  [],
  minLevel,
];

// La sesión de los helpers es clase 8 (ASK|38|Dcuno|1|8|...).
const lang: LangData = {
  classes: {
    G: {
      "8": {
        b15: [
          [0, 1],
          [100, 2],
        ],
        b12: [[0, 3]],
      },
    },
  },
  spells: { S: { "161": { l2: grade(1), l6: grade(101) } } },
};

const sends = (effects: { type: string; line?: string }[]) =>
  effects.filter((e) => e.type === "send").map((e) => e.line);

function state(
  capital: number,
  points: number,
  spell = "161~1~_;",
  intBase = 0,
): SessionState {
  return feed(reduce, worldState(), [
    `SL${spell}`,
    AS(capital, points, intBase),
  ]);
}

describe("boostStat", () => {
  it("sends AB with the stat and the points when capital covers the first point", () => {
    const out = handleIntent(
      state(3, 0),
      { type: "boostStat", statId: 15, points: 3 },
      0,
      lang,
    );
    expect(out.result).toEqual({ ok: true });
    expect(sends(out.effects)).toEqual(["AB15|3"]);
  });

  it("refuses without capital, below the first tier cost and with a bad stat", () => {
    const i = (statId: number, points = 1) =>
      ({ type: "boostStat", statId, points }) as const;
    expect(handleIntent(state(0, 0), i(15), 0, lang).result).toEqual({
      ok: false,
      reason: "noCapital",
    });
    expect(handleIntent(state(2, 0), i(12), 0, lang).result).toEqual({
      ok: false,
      reason: "noCapital",
    });
    expect(handleIntent(state(9, 0), i(9), 0, lang).result).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(handleIntent(state(9, 0), i(10, 0), 0, lang).result).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("uses the tier of the current base and skips the preview without class tiers", () => {
    // Base 100: el primer punto cuesta 2 y hay 1 de capital.
    const s = state(1, 0, "161~1~_;", 100);
    const boost = { type: "boostStat", statId: 15, points: 1 } as const;
    expect(handleIntent(s, boost, 0, lang).result).toEqual({
      ok: false,
      reason: "noCapital",
    });
    // Sin lang de clase (21 a 27): se envía y manda el As.
    expect(handleIntent(s, boost, 0).result).toEqual({ ok: true });
  });
});

describe("spell upgrade and downgrade", () => {
  it("sends SB when points and level allow", () => {
    const out = handleIntent(
      state(0, 1),
      { type: "upgradeSpell", spellId: 161 },
      0,
      lang,
    );
    expect(sends(out.effects)).toEqual(["SB161"]);
  });

  it("refuses without points, at max level, by character level and for unknown spells", () => {
    const up = { type: "upgradeSpell", spellId: 161 } as const;
    expect(handleIntent(state(0, 0), up, 0, lang).result).toEqual({
      ok: false,
      reason: "noSpellPoints",
    });
    expect(handleIntent(state(0, 9, "161~6~_;"), up, 0, lang).result).toEqual({
      ok: false,
      reason: "maxLevel",
    });
    // Nivel 5 con 9 puntos: el grado 6 pide personaje 101 y el de la sesión es 1.
    expect(handleIntent(state(0, 9, "161~5~_;"), up, 0, lang).result).toEqual({
      ok: false,
      reason: "spellLevel",
    });
    expect(
      handleIntent(state(0, 9), { type: "upgradeSpell", spellId: 5 }, 0, lang)
        .result,
    ).toEqual({ ok: false, reason: "notFound" });
  });

  it("sends SD and refuses at level 1", () => {
    const down = { type: "downgradeSpell", spellId: 161 } as const;
    expect(
      sends(handleIntent(state(0, 0, "161~3~_;"), down, 0).effects),
    ).toEqual(["SD161"]);
    expect(handleIntent(state(0, 0), down, 0).result).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});
