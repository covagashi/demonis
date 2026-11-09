import type {
  CharacterSheet,
  SpellBook,
  SpellDetail,
  SpellRow,
} from "@dc/game-core";

/** Tramos de fuerza del Yopuka (`lang.classes.G[8].b10`). */
const STRENGTH_TIERS = [
  [0, 1],
  [100, 2],
  [200, 3],
  [300, 4],
  [400, 5],
] as const;

export function makeSheet(over: Partial<CharacterSheet> = {}): CharacterSheet {
  const row = (
    statId: number,
    base: number,
    bonus: number,
    nextCost: number,
  ) => ({
    statId,
    effectId: 0,
    base,
    bonus,
    total: base + bonus,
    gifts: 0,
    buff: 0,
    equipment: bonus,
    nextCost,
    tiers: statId === 10 ? STRENGTH_TIERS : ([[0, nextCost]] as const),
  });
  return {
    name: "Aldebrand",
    classId: 8,
    className: "Yopuka",
    level: 87,
    xp: {
      current: 2_154_330,
      min: 1_948_000,
      max: 2_300_000,
      progress: 0.58,
      mode: "level",
      rank: null,
    },
    energy: { current: 7466, max: 10000 },
    hp: { current: 1048, max: 1071 },
    ap: 9,
    mp: 4,
    range: 1,
    initiative: 640,
    prospecting: 105,
    capital: 25,
    alignmentId: 0,
    alignmentGrade: 0,
    honor: 0,
    dishonor: 0,
    rows: [
      row(10, 200, 264, 3),
      row(11, 105, 481, 1),
      row(12, 0, 65, 3),
      row(13, 0, 0, 1),
      row(14, 0, 0, 1),
      row(15, 0, 0, 1),
    ],
    effects: {},
    inFight: false,
    ...over,
  };
}

export function spellRow(over: Partial<SpellRow> & { id: number }): SpellRow {
  return {
    name: `Hechizo ${over.id}`,
    level: 1,
    learnLevel: 1,
    barPosition: null,
    iconId: over.id,
    iconColors: null,
    ap: 3,
    upgrade: { ok: true, cost: 1, nextLevel: 2 },
    downgradeRefund: 0,
    ...over,
  };
}

export function makeBook(
  rows: readonly SpellRow[],
  over: Partial<SpellBook> = {},
): SpellBook {
  return { spellPoints: 5, charLevel: 87, rows, inFight: false, ...over };
}

export function detailOf(spellId: number, level: number): SpellDetail {
  return {
    id: spellId,
    level,
    description: "Causa daños de tierra.",
    ap: 3,
    poMin: 1,
    poMax: 1,
    poModifiable: false,
    critical: 50,
    fail: 100,
    perTurn: 0,
    lineOnly: true,
    needLos: true,
    minLevel: 1,
    effects: ["Daños: 2 a 10 (tierra)"],
    criticalEffects: ["Daños: 7 a 15 (tierra)"],
  };
}
