/**
 * Datos de prueba de Héroes II (sprint 20, T11) para tests y capturas
 * (`apps/desktop/e2e/visual/heroes-ii.spec.ts`): el equipo de `demoData.ts` en el mundo, un plan
 * «Preparar la selección» preparado, en marcha y con resultados mixtos, el seguimiento con un
 * héroe suspendido y una cola de turnos con tres héroes. Los estados reales los prueban los tests
 * de `packages/game-core/test/heroes/` (planificador, seguimiento y eventos de pelea).
 */

import {
  type ActionStatus,
  FOLLOW_STATUS_TEXTS,
  FOLLOW_SUSPEND_TEXTS,
  type FollowRowStatus,
  type HeroesPreferences,
  type HeroesSnapshot,
  type HeroSessionView,
  type PlanAction,
  type PlannerSnapshot,
  type PlanResult,
  type PlanView,
  planStages,
  type SessionId,
  translateServerMessage,
  type WorldFollowSnapshot,
} from "@dc/game-core";

import { DEMO_HEROES_PREFERENCES, DEMO_HEROES_SNAPSHOT } from "./demoData";

const TEAM = new Set<SessionId>(["h1", "h2", "h3", "h4"]);

function inWorld(row: HeroSessionView): HeroSessionView {
  return TEAM.has(row.id)
    ? { ...row, fight: false, turn: null, state: "world" }
    : row;
}

/** Los cuatro primeros héroes conectados en el mundo, sin pelea ni avisos. */
export const DEMO_TEAM_SNAPSHOT: HeroesSnapshot = {
  ...DEMO_HEROES_SNAPSHOT,
  locked: false,
  lastConsultedId: null,
  servingId: null,
  queue: [],
  notices: [],
  sessions: DEMO_HEROES_SNAPSHOT.sessions.map(inWorld),
};

const ref = (profile: string, character: string) => ({ profile, character });
const MULLY = ref("primary-1", "101");
const LOOT_UN = ref("secondary-2", "102");
const LOOT_DEUX = ref("secondary-3", "103");
const LOOT_TROIS = ref("secondary-4", "104");

/** Mully maestro previsto; los cuatro seleccionados; seguimiento en círculo con dos miembros. */
export const DEMO_TEAM_PREFERENCES: HeroesPreferences = {
  ...DEMO_HEROES_PREFERENCES,
  selected: [MULLY, LOOT_UN, LOOT_DEUX, LOOT_TROIS],
  master: MULLY,
  loot: true,
  follow: {
    enabled: true,
    resume: true,
    formation: "circle",
    graphics: "light",
    members: [
      { ...LOOT_UN, enabled: true },
      { ...LOOT_DEUX, enabled: true },
      { ...LOOT_TROIS, enabled: false },
    ],
  },
};

/** Plan preparado a la hora 0: caduca a los 60 s. */
export const DEMO_PLAN: PlanView = {
  token: "demo-plan",
  kind: "prepare",
  master: { sessionId: "h1", epoch: 1, characterId: "101", name: "Mully" },
  expiresAt: 60_000,
  stages: planStages("prepare", true),
  entries: [
    { id: "h1", name: "Mully", label: "Mully", problem: null },
    { id: "h2", name: "Loot-Un", label: "Loot-Un", problem: null },
    { id: "h3", name: "Loot-Deux", label: "Loot-Deux", problem: null },
    {
      id: "h4",
      name: "Loot-Trois",
      label: "Loot-Trois",
      problem: "Hay otro personaje conectado en esta cuenta",
    },
  ],
};

function result(
  id: SessionId,
  name: string,
  action: PlanAction,
  status: ActionStatus,
  fr: string,
): PlanResult {
  return { id, name, action, status, message: translateServerMessage(fr) };
}

export const DEMO_PLANNER_IDLE: PlannerSnapshot = {
  running: false,
  stage: null,
  plan: null,
  last: [],
};

export const DEMO_PLANNER_READY: PlannerSnapshot = {
  ...DEMO_PLANNER_IDLE,
  plan: DEMO_PLAN,
};

/** Etapa 2 de 5 en marcha, con los resultados de la primera. */
export const DEMO_PLANNER_RUNNING: PlannerSnapshot = {
  running: true,
  stage: { index: 2, total: 5, action: "travel" },
  plan: DEMO_PLAN,
  last: [
    result("h2", "Loot-Un", "group", "confirmed", "Groupe rejoint"),
    result("h3", "Loot-Deux", "group", "already", "Déjà dans ce groupe"),
  ],
};

/** Plan terminado con resultados mixtos: confirmado, ya hecho, rechazado e incierto. */
export const DEMO_PLANNER_RESULTS: PlannerSnapshot = {
  running: false,
  stage: null,
  plan: null,
  last: [
    result("h2", "Loot-Un", "group", "confirmed", "Groupe rejoint"),
    result("h3", "Loot-Deux", "group", "already", "Déjà dans ce groupe"),
    result(
      "h2",
      "Loot-Un",
      "travel",
      "confirmed",
      "Carte du maître rejointe (sans coût)",
    ),
    result(
      "h3",
      "Loot-Deux",
      "travel",
      "uncertain",
      "Téléportation non confirmée ; vérifier avant toute nouvelle action",
    ),
    result("h2", "Loot-Un", "unfollow", "confirmed", "Suivi actuel compatible"),
    result(
      "h2",
      "Loot-Un",
      "follow",
      "refused",
      "Le maître prévu suit déjà un autre maître",
    ),
  ],
};

function row(
  kind: FollowRowStatus["kind"],
  reason: FollowRowStatus["reason"] = null,
): FollowRowStatus {
  const base = FOLLOW_STATUS_TEXTS[kind];
  return {
    kind,
    reason,
    text: reason === null ? base : `${base}: ${FOLLOW_SUSPEND_TEXTS[reason]}`,
  };
}

/** Maestro confirmado (Mully); Loot-Un suspendido por un desplazamiento rechazado. */
export const DEMO_FOLLOW_SNAPSHOT: WorldFollowSnapshot = {
  leader: { id: "h1", characterId: "101", name: "Mully", origin: "confirmed" },
  rows: new Map<SessionId, FollowRowStatus>([
    ["h1", row("sameMap")],
    ["h2", row("suspended", "rejected")],
    ["h3", row("following")],
    ["h4", row("disabled")],
    ["h5", row("disconnected")],
    ["h6", row("disconnected")],
    ["h7", row("disconnected")],
    ["h8", row("disconnected")],
  ]),
  lastRoute: null,
};

/** Pelea con tres héroes en la cola: juega Loot-Un, esperan Loot-Deux y Loot-Trois; vista bloqueada. */
export const DEMO_TURN_QUEUE_SNAPSHOT: HeroesSnapshot = {
  ...DEMO_HEROES_SNAPSHOT,
  locked: true,
  servingId: "h2",
  queue: ["h2", "h3", "h4"],
  notices: [],
  sessions: DEMO_HEROES_SNAPSHOT.sessions.map((s) =>
    s.id === "h4"
      ? { ...s, turn: { actorId: "104", sequence: 8 }, state: "turnWaiting" }
      : s,
  ),
};
