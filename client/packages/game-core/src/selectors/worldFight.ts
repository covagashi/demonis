/**
 * Escena de pelea del modelo del mundo (sprint 18, T1; ampliación de C7). Contrato en
 * `docs/fight-ui.md` §4: qué lleva `WorldFightModel`, cuándo cambia y cómo `diffWorld` emite
 * `fight.model` y `fight.fx`.
 */

import type { LangData } from "../lang/types";
import type { FightEvent, FightState } from "../state/fight";
import type { SessionState } from "../state/types";
import type { SessionId } from "../transport";
import type {
  CreatureSource,
  FxCommand,
  WorldFightModel,
  WorldFollowGraphics,
  WorldFxBatch,
} from "../world/types";
import { selectPlayedId, selectPlayedTeam } from "./fight";
import { fightFxCommands } from "./fightFx";

/** Opciones de `selectWorldModel` que no salen del estado de la sesión. */
export interface WorldModelOptions {
  /** `settings.fight.creatures`; por defecto `false`. */
  creatures?: boolean;
  /** Lang completo para `fightFxCommands`; sin él, `fx` va vacío (bot, tests del mapa). */
  lang?: LangData;
  /**
   * Sprint 20 (T8): gráficos del seguimiento (`heroes.preferences.follow.graphics`) e ids de
   * personaje del equipo. El modelo los copia en `heroTeam` con el personaje de la sesión.
   */
  heroTeam?: {
    graphics: WorldFollowGraphics;
    characterIds: ReadonlySet<number>;
  };
}

const NO_FX: readonly WorldFxBatch[] = Object.freeze([]);
const NONE: CreatureSource = Object.freeze({ kind: "none" });

interface FxMemo {
  lang: LangData;
  commands: readonly FxCommand[];
}

/** Comandos por identidad de evento: se calculan una vez, con el estado de cuando llegó. */
const fxByEvent = new WeakMap<FightEvent, FxMemo>();

function commandsOf(
  event: FightEvent,
  state: SessionState,
  lang: LangData,
): readonly FxCommand[] {
  const hit = fxByEvent.get(event);
  if (hit !== undefined && hit.lang === lang) return hit.commands;
  const commands = fightFxCommands([event], state, lang);
  fxByEvent.set(event, { lang, commands });
  return commands;
}

function sameMap<K, V>(a: ReadonlyMap<K, V>, b: ReadonlyMap<K, V>): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const [k, v] of a) if (b.get(k) !== v) return false;
  return true;
}

function sameSet<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
}

function sameSource(a: CreatureSource, b: CreatureSource): boolean {
  if (a === b) return true;
  if (a.kind === "character" && b.kind === "character") {
    return a.classId === b.classId;
  }
  if (a.kind === "monster" && b.kind === "monster") {
    return a.templateId === b.templateId;
  }
  return a.kind === b.kind;
}

function sameSources(
  a: ReadonlyMap<number, CreatureSource>,
  b: ReadonlyMap<number, CreatureSource>,
): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const [k, v] of a) {
    const w = b.get(k);
    if (w === undefined || !sameSource(v, w)) return false;
  }
  return true;
}

function sourceOf(state: SessionState, fight: FightState, id: number) {
  const fighter = fight.fighters.get(id);
  if (fighter === undefined || fighter.summonedBy !== null) return NONE;
  const wire = state.actors.get(id)?.wire;
  if (fighter.kind === "player" && wire?.type === "fighterPlayer") {
    return { kind: "character", classId: wire.classId } as const;
  }
  if (fighter.kind === "monster" && wire?.type === "fighterMonster") {
    return { kind: "monster", templateId: wire.templateId } as const;
  }
  return NONE;
}

/**
 * Lo que `diffWorld` compara para `fight.model`: todos los campos salvo `lastSeq` y `fx`. Los
 * `Map`/`Set` se comparan por identidad (la estabilidad la garantiza `selectWorldFight`).
 */
export function sameFightScene(
  a: WorldFightModel,
  b: WorldFightModel,
): boolean {
  return (
    a.teams === b.teams &&
    a.ready === b.ready &&
    a.hidden === b.hidden &&
    a.showTeamCircles === b.showTeamCircles &&
    a.creatures === b.creatures &&
    a.fightKey === b.fightKey &&
    a.phase === b.phase &&
    a.playedId === b.playedId &&
    a.playedTeam === b.playedTeam &&
    a.sources === b.sources
  );
}

interface CacheEntry {
  fight: FightState;
  actors: SessionState["actors"];
  playedId: number | null;
  creatures: boolean;
  lang: LangData | undefined;
  model: WorldFightModel;
}

/** Como la de `selectWorldModel`: como mucho 8 sesiones. */
const CACHE_LIMIT = 8;
const cache = new Map<SessionId, CacheEntry>();

/**
 * `WorldFightModel` de la sesión, o `null` fuera de pelea. Referencialmente estable: con la misma
 * pelea, los mismos actores, el mismo jugado y las mismas opciones, el mismo objeto; si cambia
 * algo, los `Map`/`Set` con el mismo contenido conservan su identidad, y si tampoco cambian
 * `lastSeq` ni la escena, se devuelve el modelo anterior.
 */
export function selectWorldFight(
  state: SessionState,
  options: WorldModelOptions = {},
): WorldFightModel | null {
  const fight = state.fight;
  if (fight === null) {
    cache.delete(state.sessionId);
    return null;
  }
  const creatures = options.creatures ?? false;
  const lang = options.lang;
  const playedId = selectPlayedId(state);
  const hit = cache.get(state.sessionId);
  if (
    hit !== undefined &&
    hit.fight === fight &&
    hit.actors === state.actors &&
    hit.playedId === playedId &&
    hit.creatures === creatures &&
    hit.lang === lang
  ) {
    return hit.model;
  }
  const prev =
    hit !== undefined && hit.model.fightKey === fight.fightKey
      ? hit.model
      : undefined;

  const teams = new Map<number, 0 | 1>();
  const ready = new Set<number>();
  const hidden = new Set<number>();
  const sources = new Map<number, CreatureSource>();
  for (const f of fight.fighters.values()) {
    teams.set(f.id, f.team);
    if (f.ready && fight.phase === "placement") ready.add(f.id);
    if (f.hidden) hidden.add(f.id);
    sources.set(f.id, sourceOf(state, fight, f.id));
  }

  let fx: readonly WorldFxBatch[] = NO_FX;
  if (lang !== undefined) {
    if (
      prev !== undefined &&
      hit?.lang === lang &&
      prev.lastSeq === fight.eventSeq
    ) {
      fx = prev.fx;
    } else {
      const batches: WorldFxBatch[] = [];
      for (const event of fight.events) {
        const commands = commandsOf(event, state, lang);
        if (commands.length > 0) batches.push({ seq: event.seq, commands });
      }
      fx = batches.length === 0 ? NO_FX : batches;
    }
  }

  const fresh: WorldFightModel = {
    teams:
      prev !== undefined && sameMap(prev.teams, teams) ? prev.teams : teams,
    ready:
      prev !== undefined && sameSet(prev.ready, ready) ? prev.ready : ready,
    hidden:
      prev !== undefined && sameSet(prev.hidden, hidden) ? prev.hidden : hidden,
    showTeamCircles: fight.phase === "active",
    creatures,
    fightKey: fight.fightKey,
    phase: fight.phase,
    playedId,
    playedTeam: selectPlayedTeam(state),
    sources:
      prev !== undefined && sameSources(prev.sources, sources)
        ? prev.sources
        : sources,
    lastSeq: fight.eventSeq,
    fx,
  };
  const model =
    prev !== undefined &&
    sameFightScene(prev, fresh) &&
    prev.lastSeq === fresh.lastSeq &&
    prev.fx === fresh.fx
      ? prev
      : fresh;

  cache.delete(state.sessionId);
  cache.set(state.sessionId, {
    fight,
    actors: state.actors,
    playedId,
    creatures,
    lang,
    model,
  });
  if (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next();
    if (!oldest.done) cache.delete(oldest.value);
  }
  return model;
}

/**
 * `fight.fx` de `prev` a `next` (`docs/fight-ui.md` §4): los comandos de los lotes con
 * `seq > prev.lastSeq` si es la misma pelea; todos los de `next` si `prev` no tenía pelea o era
 * otra. `null` si no hay ningún comando.
 */
export function newFxCommands(
  prev: WorldFightModel | null,
  next: WorldFightModel,
): { fromSeq: number; commands: FxCommand[] } | null {
  const after =
    prev !== null && prev.fightKey === next.fightKey ? prev.lastSeq : 0;
  let fromSeq = -1;
  const commands: FxCommand[] = [];
  for (const batch of next.fx) {
    if (batch.seq <= after) continue;
    if (fromSeq < 0) fromSeq = batch.seq;
    commands.push(...batch.commands);
  }
  return commands.length === 0 ? null : { fromSeq, commands };
}
