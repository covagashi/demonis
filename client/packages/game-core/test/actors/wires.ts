/**
 * `ActorWire` de prueba escritos a mano (sprint 13, T3): no pasan por `parseServer` (que es de T2) y
 * un lang literal con los valores reales del lang `es` medidos en T1.
 */

import type {
  AccessoriesWire,
  AccessoryWire,
  ActorListPacket,
  ActorWire,
  CollectorActorWire,
  ColorsWire,
  FighterCollectorActorWire,
  FighterMonsterActorWire,
  FighterPlayerActorWire,
  GfxEntry,
  GfxField,
  GmEntry,
  MerchantActorWire,
  MonsterActorWire,
  MonsterGroupActorWire,
  MutantActorWire,
  NpcActorWire,
  ParkMountActorWire,
  PlayerActorWire,
  PrismActorWire,
} from "@dc/protocol";

import type { LangData } from "../../src/lang/types";

export const NO_COLORS: ColorsWire = [null, null, null];
export const NO_ACCESSORIES: AccessoriesWire = [null, null, null, null, null];
const NO_ALIGNMENT = {
  index: 0,
  value: 0,
  grade: 0,
  levelPlusId: null,
  fallen: false,
} as const;

export function gfxEntry(gfxId: number, scale = 100): GfxEntry {
  return { gfxId, scaleX: scale, scaleY: scale };
}

export function gfxField(
  gfxId: number,
  extra: Partial<GfxField> = {},
): GfxField {
  return {
    main: gfxEntry(gfxId),
    followers: [],
    shape: "none",
    noFlip: false,
    allowGhost: true,
    ...extra,
  };
}

export function acc(
  templateId: number,
  type: number | null = null,
  frame: number | null = null,
): AccessoryWire {
  return { templateId, type, frame };
}

export function accs(a: readonly (AccessoryWire | null)[]): AccessoriesWire {
  return [a[0] ?? null, a[1] ?? null, a[2] ?? null, a[3] ?? null, a[4] ?? null];
}

interface Common {
  id: number;
  cell?: number | undefined;
  dir?: number | undefined;
}

function common(c: Common) {
  return { id: c.id, cell: c.cell ?? 100, dir: c.dir ?? 1, raw: `raw${c.id}` };
}

export function player(c: Common & Partial<PlayerActorWire>): PlayerActorWire {
  const { id, cell, dir, ...rest } = c;
  return {
    ...common({ id, cell, dir }),
    type: "player",
    name: `Pj${id}`,
    classId: 1,
    titleId: null,
    titleParam: null,
    gfx: gfxField(10),
    sex: 0,
    alignment: NO_ALIGNMENT,
    colors: NO_COLORS,
    accessories: NO_ACCESSORIES,
    aura: 0,
    emote: "",
    emoteTimer: "",
    guild: null,
    speed: 0,
    mount: null,
    dead: false,
    ...rest,
  };
}

/** PNJ 192 del lang. */
export function npc(c: Common & Partial<NpcActorWire>): NpcActorWire {
  const { id, cell, dir, ...rest } = c;
  return {
    ...common({ id, cell, dir }),
    type: "npc",
    templateId: 192,
    gfx: gfxField(9000),
    sex: 0,
    colors: NO_COLORS,
    accessories: NO_ACCESSORIES,
    extraClip: -1,
    customArtwork: null,
    ...rest,
  };
}

/** Grupo del ejemplo del sprint: Dragodinde Amande (nivel 5) y Rousse (nivel 8). */
export function group(
  c: Common & Partial<MonsterGroupActorWire>,
): MonsterGroupActorWire {
  const { id, cell, dir, ...rest } = c;
  return {
    ...common({ id, cell, dir }),
    type: "monsterGroup",
    bonus: 0,
    noFlip: false,
    members: [
      {
        templateId: 171,
        gfx: gfxEntry(1500, 80),
        level: 5,
        colors: [0xffebcd, null, 0xffebcd],
        accessories: accs([null, acc(0x1c3c), acc(0x1c40)]),
      },
      {
        templateId: 200,
        gfx: gfxEntry(1501),
        level: 8,
        colors: NO_COLORS,
        accessories: NO_ACCESSORIES,
      },
    ],
    ...rest,
  };
}

export function monster(
  c: Common & Partial<MonsterActorWire>,
): MonsterActorWire {
  const { id, cell, dir, ...rest } = c;
  return {
    ...common({ id, cell, dir }),
    type: "monster",
    templateId: 171,
    gfx: gfxField(1500),
    grade: 2,
    colors: NO_COLORS,
    accessories: accs([null, acc(0x1c3c), acc(0x1c40), null]),
    ...rest,
  };
}

export function merchant(
  c: Common & Partial<MerchantActorWire>,
): MerchantActorWire {
  const { id, cell, dir, ...rest } = c;
  return {
    ...common({ id, cell, dir }),
    type: "merchant",
    name: "Tendero",
    gfx: gfxField(20),
    colors: NO_COLORS,
    accessories: NO_ACCESSORIES,
    guild: null,
    offlineType: 0,
    ...rest,
  };
}

export function collector(
  c: Common & Partial<CollectorActorWire>,
): CollectorActorWire {
  const { id, cell, dir, ...rest } = c;
  return {
    ...common({ id, cell, dir }),
    type: "collector",
    nameIds: [1, 1],
    gfx: gfxField(6000),
    guildLevel: 10,
    guild: { name: "Los Tofus", emblem: null },
    ...rest,
  };
}

export function parkMount(
  c: Common & Partial<ParkMountActorWire>,
): ParkMountActorWire {
  const { id, cell, dir, ...rest } = c;
  return {
    ...common({ id, cell, dir }),
    type: "parkMount",
    name: "",
    gfx: gfxField(7002),
    ownerName: "Sans Maitre",
    level: 5,
    modelId: 1,
    ...rest,
  };
}

export function prism(c: Common & Partial<PrismActorWire>): PrismActorWire {
  const { id, cell, dir, ...rest } = c;
  return {
    ...common({ id, cell, dir }),
    type: "prism",
    name: "Prisma",
    gfx: gfxField(8100),
    level: 3,
    grade: 1,
    alignment: 2,
    ...rest,
  };
}

export function mutant(c: Common & Partial<MutantActorWire>): MutantActorWire {
  const { id, cell, dir, ...rest } = c;
  return {
    ...common({ id, cell, dir }),
    type: "mutant",
    variant: -7,
    name: "Mutante",
    gfx: gfxField(30),
    ...rest,
  };
}

export function fighterPlayer(
  c: Common & Partial<FighterPlayerActorWire>,
): FighterPlayerActorWire {
  const { id, cell, dir, ...rest } = c;
  return {
    ...common({ id, cell, dir }),
    type: "fighterPlayer",
    name: `Lucha${id}`,
    classId: 2,
    gfx: gfxField(11),
    sex: 1,
    level: 77,
    alignment: NO_ALIGNMENT,
    colors: [0x111111, 0x222222, 0x333333],
    accessories: accs([null, acc(500)]),
    lp: 100,
    ap: 6,
    mp: 3,
    resistances: [0, 0, 0, 0, 0, 0, 0],
    team: 0,
    mount: null,
    lpMax: null,
    ...rest,
  };
}

export function fighterMonster(
  c: Common & Partial<FighterMonsterActorWire>,
): FighterMonsterActorWire {
  const { id, cell, dir, ...rest } = c;
  return {
    ...common({ id, cell, dir }),
    type: "fighterMonster",
    templateId: 200,
    gfx: gfxField(1501),
    grade: 1,
    colors: [0xaabbcc, null, null],
    accessories: NO_ACCESSORIES,
    lp: 300,
    ap: 6,
    mp: 3,
    resistances: [],
    team: 1,
    lpMax: null,
    ...rest,
  };
}

export function fighterCollector(
  c: Common & Partial<FighterCollectorActorWire>,
): FighterCollectorActorWire {
  const { id, cell, dir, ...rest } = c;
  return {
    ...common({ id, cell, dir }),
    type: "fighterCollector",
    nameIds: [1, 1],
    gfx: gfxField(6000),
    level: 20,
    lp: 1,
    ap: 2,
    mp: 4,
    resistances: [10, 10, 10, 10, 10, 10, 10],
    team: 1,
    ...rest,
  };
}

export function add(actor: ActorWire): GmEntry {
  return { op: "add", actor };
}

export function alter(actor: ActorWire): GmEntry {
  return { op: "alter", actor };
}

export function remove(id: number): GmEntry {
  return { op: "remove", id };
}

export function gm(...entries: GmEntry[]): ActorListPacket {
  return { kind: "actor.list", entries };
}

/** Valores reales del lang `es` medidos en T1 (familias tal como las publica el sprint 06). */
export const TEST_LANG: LangData = {
  items: {
    I: {
      u: {
        500: { t: 5, g: 17 },
        703: { t: 16, g: 9 },
        777: { t: 17, g: 10 },
        7228: { t: 16, g: 145 },
        7232: { t: 17, g: 111 },
      },
    },
  },
  npc: { N: { d: { 192: { n: "Hersa Griffe Sombre " } } } },
  monsters: {
    M: {
      171: {
        n: "Dragodinde Amande Sauvage",
        a: -1,
        g1: { l: 25 },
        g2: { l: 26 },
      },
      200: { n: "Dragodinde Rousse Sauvage", a: -1, g1: { l: 35 } },
      300: { n: "Bouftou Bonta", a: 1, g1: { l: 3 } },
    },
  },
  rides: {
    RI: {
      1: {
        g: "7002",
        c1: "16772045",
        c2: "-1",
        c3: "16772045",
        n: "Dragodinde Amande Sauvage",
      },
      12: {
        g: "7002",
        c1: "16747520",
        c2: "1703936",
        c3: "1774084",
        n: "Dragodinde Ebano et Rousse",
      },
    },
  },
  names: { NF: { f: { 1: "Ael" }, n: { 1: "Do'Anister" } } },
  lang: {
    LEVEL: "Niveau",
    MOUNT_PARK_OVERHEAD: "Monture de %3\n%1\nNiveau %2",
  },
};
