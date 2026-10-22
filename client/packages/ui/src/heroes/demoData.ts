/**
 * Equipo de prueba del panel Héroes (sprint 19, T8) para historias, tests y capturas
 * (`apps/desktop/e2e/visual/heroes.spec.ts`): 8 filas, una por estado de tarjeta, con los nombres y
 * las cifras de `mode-heros.png` (Mully y los Loot). Son datos de presentación: los estados que
 * produce el gestor de verdad se prueban en `packages/game-core/test/heroes/manager.test.ts`.
 */

import {
  DEFAULT_HEROES_PREFERENCES,
  HERO_PROFILE_KEYS,
  type HeroCard,
  type HeroCharacter,
  type HeroesPreferences,
  type HeroesRoster,
  type HeroesSnapshot,
  type HeroSessionView,
  type SessionId,
} from "@dc/game-core";

const MAP = "7438";

function character(
  id: string,
  name: string,
  classId: number,
  level: number,
): HeroCharacter {
  return {
    id,
    name,
    classId,
    level,
    prestige: null,
    portraitId: null,
    map: MAP,
  };
}

function row(
  id: SessionId,
  label: string,
  over: Partial<HeroSessionView> = {},
): HeroSessionView {
  return {
    id,
    profileKey: HERO_PROFILE_KEYS[id] ?? id,
    label,
    primary: id === "h1",
    attached: true,
    epoch: 1,
    sequence: 4,
    status: "connected",
    character: null,
    fight: false,
    turn: null,
    lastError: null,
    state: "world",
    ...over,
  };
}

const CLASS_NAMES: Readonly<Record<number, string>> = {
  3: "Anutrof",
  9: "Yopuka",
  11: "Sacrógrito",
  12: "Pandawa",
};

function card(
  ch: HeroCharacter,
  over: Omit<Partial<HeroCard>, "hp" | "energy" | "pods" | "kamas"> & {
    hp: [number, number];
    energy?: [number, number];
    pods: [number, number];
    kamas: number;
  },
): HeroCard {
  const { hp, energy = [10000, 10000], pods, kamas, ...rest } = over;
  return {
    phase: "world",
    name: ch.name,
    className: CLASS_NAMES[ch.classId ?? 0] ?? null,
    level: ch.level,
    serverName: "Pippop",
    mapId: Number(MAP),
    coords: { x: 6, y: -24 },
    hp: { value: hp[0], max: hp[1] },
    energy: { value: energy[0], max: energy[1] },
    pods: { value: pods[0], max: pods[1] },
    kamas,
    inFight: false,
    ...rest,
  };
}

const mully = character("101", "Mully", 9, 133);
const lootUn = character("102", "Loot-Un", 3, 135);
const lootDeux = character("103", "Loot-Deux", 3, 134);
const lootTrois = character("104", "Loot-Trois", 3, 131);

const SESSIONS: readonly HeroSessionView[] = [
  row("h1", "Mully", { character: mully }),
  row("h2", "Loot-Un", {
    character: lootUn,
    fight: true,
    turn: { actorId: "102", sequence: 9 },
    state: "turnActive",
  }),
  row("h3", "Loot-Deux", {
    character: lootDeux,
    fight: true,
    turn: { actorId: "103", sequence: 7 },
    state: "turnWaiting",
  }),
  row("h4", "Loot-Trois", {
    character: lootTrois,
    fight: true,
    state: "fight",
  }),
  row("h5", "Loot-Quatre", { status: "connecting", state: "waiting" }),
  row("h6", "Loot-Cinq", {
    status: "connecting",
    attached: false,
    state: "waiting",
  }),
  row("h7", "Panda-Place", {
    status: "disconnected",
    attached: false,
    epoch: 2,
    state: "disconnected",
    lastError: "AlEf",
  }),
  row("h8", "Tank", {
    status: "disconnected",
    attached: false,
    epoch: 0,
    state: "disconnected",
  }),
];

/** Equipo de 8 con el modo activo: mundo, turno activo, turno en espera, combate, «Elige personaje», conectando, error y desconectada. */
export const DEMO_HEROES_SNAPSHOT: HeroesSnapshot = {
  enabled: true,
  autoSwitch: true,
  locked: true,
  activeId: "h1",
  lastConsultedId: "h2",
  servingId: "h2",
  limit: 8,
  queue: ["h2", "h3"],
  notices: [
    {
      kind: "fight-start",
      sessionId: "h2",
      name: "Loot-Un",
      text: "Combate empezado",
      at: 1,
    },
    {
      kind: "disconnected",
      sessionId: "h8",
      name: "Tank",
      text: "Desconexión",
      at: 2,
    },
    {
      kind: "connection-error",
      sessionId: "h7",
      name: "Panda-Place",
      text: "Error de conexión",
      at: 3,
      detail: "AlEf",
    },
    {
      kind: "turn-active",
      sessionId: "h2",
      name: "Loot-Un",
      text: "Te toca: Loot-Un",
      at: 4,
    },
  ],
  sessions: SESSIONS,
};

export const DEMO_HERO_CARDS: Readonly<Partial<Record<SessionId, HeroCard>>> = {
  h1: card(mully, {
    hp: [1176, 1176],
    energy: [7466, 10000],
    pods: [10235, 11191],
    kamas: 3042378,
  }),
  h2: card(lootUn, {
    hp: [512, 770],
    pods: [115, 9979],
    kamas: 84436,
    inFight: true,
  }),
  h3: card(lootDeux, {
    hp: [765, 765],
    pods: [95, 10099],
    kamas: 83956,
    inFight: true,
  }),
  h4: card(lootTrois, {
    hp: [750, 750],
    pods: [78, 10099],
    kamas: 79028,
    inFight: true,
  }),
  h5: {
    phase: "charPick",
    name: null,
    className: null,
    level: null,
    serverName: "Pippop",
    mapId: null,
    coords: null,
    hp: null,
    energy: null,
    pods: null,
    kamas: null,
    inFight: false,
  },
};

/** Mully, maestro previsto; Mully y Loot-Un seleccionados para las acciones. */
export const DEMO_HEROES_PREFERENCES: HeroesPreferences = {
  ...DEFAULT_HEROES_PREFERENCES,
  selected: [
    { profile: "primary-1", character: "101" },
    { profile: "secondary-2", character: "102" },
  ],
  master: { profile: "primary-1", character: "101" },
};

/** Modo apagado: la principal en el mundo y las secundarias conservadas pero desconectadas. */
export const DEMO_HEROES_DISABLED: HeroesSnapshot = {
  enabled: false,
  autoSwitch: true,
  locked: false,
  activeId: "h1",
  lastConsultedId: null,
  servingId: null,
  limit: 8,
  queue: [],
  notices: [],
  sessions: [
    row("h1", "Mully", { character: mully }),
    ...["Loot-Un", "Loot-Deux", "Loot-Trois"].map((label, i) =>
      row(`h${i + 2}`, label, {
        status: "disconnected",
        attached: false,
        epoch: 2,
        state: "disconnected",
      }),
    ),
  ],
};

/** Roster de prueba con dos equipos guardados (capturas de «Equipos guardados»). */
export const DEMO_HEROES_ROSTER: HeroesRoster = {
  version: 1,
  schemaRevision: 2,
  slots: [],
  compositions: [
    {
      name: "Pandas de farmeo",
      members: [
        { profileKey: "primary-1", character: "101", label: "Mully" },
        { profileKey: "secondary-2", character: "102", label: "Loot-Un" },
        { profileKey: "secondary-3", character: "103", label: "Loot-Deux" },
        { profileKey: "secondary-4", character: "104", label: "Loot-Trois" },
      ],
      master: { profileKey: "primary-1", character: "101", label: "Mully" },
      quickSets: [],
      groups: [],
      loot: true,
      autoSwitch: true,
    },
    {
      name: "Mazmorra",
      members: [
        { profileKey: "primary-1", character: "101", label: "Mully" },
        { profileKey: "secondary-2", character: "102", label: "Loot-Un" },
      ],
      master: null,
      quickSets: [],
      groups: [],
      loot: false,
      autoSwitch: false,
    },
  ],
};
