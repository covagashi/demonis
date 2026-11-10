/**
 * Selectores del mundo (contrato C7, sprints 12 y 13). Firmas congeladas por T1; semántica en
 * `packages/world/README.md`, §4 «Selectores» y «Valores efectivos», y §15 «Actores». La parte de
 * actores (`selectWorldActors`, `actors` del modelo y sus diferencias) es del sprint 13, T3.
 */

import { selectActorLabel } from "../actors/label";
import { selectActorFollowers, selectActorLook } from "../actors/look";
import type { Actor, ActorLang, ActorMovement } from "../actors/types";
import { movementTimeline } from "../rules/movement";
import { selectMapGrid } from "../state/selectors";
import type { SessionState } from "../state/types";
import type { SessionId } from "../transport";
import type {
  WorldActorModel,
  WorldCellPin,
  WorldDiff,
  WorldEdge,
  WorldHeroTeam,
  WorldMapModel,
  WorldMarker,
  WorldModel,
} from "../world/types";
import { selectArchimonsterMarkers, selectEdgeOverlay } from "./navigation";
import {
  newFxCommands,
  sameFightScene,
  selectWorldFight,
  type WorldModelOptions,
} from "./worldFight";

/** Sin actores (compartido; no se muta). */
const NO_WORLD_ACTORS: ReadonlyMap<number, WorldActorModel> = new Map();

interface ActorModelEntry {
  lang: ActorLang;
  fighting: boolean;
  model: WorldActorModel;
}

/** `WorldActorModel` por identidad de `Actor` (con el mismo lang y el mismo booleano de pelea). */
const actorModels = new WeakMap<Actor, ActorModelEntry>();

interface ActorsEntry {
  lang: ActorLang;
  fighting: boolean;
  /** Luchadores de la pelea (su `dead` saca al actor del mundo); `null` fuera de pelea. */
  fighters: Fighters;
  actors: ReadonlyMap<number, WorldActorModel>;
}

type Fighters = NonNullable<SessionState["fight"]>["fighters"] | null;

/** Resultado por identidad del `Map` de actores del estado. */
const actorMaps = new WeakMap<ReadonlyMap<number, Actor>, ActorsEntry>();

/**
 * Gesto del actor fuera de pelea (sprint 51, H27): el de `eUK` se reproduce como `emote<n>`
 * (`Emotes.as:45-54`, `setSpriteTimerAnim` sin temporizador; el clip pasa solo a
 * `emoteStatic<n>`), y el que trae el alta (`GM`, campo 14) arranca en `EmoteStatic<n>`
 * (`CharactersManager.as:141`).
 */
function emoteAnim(actor: Actor): WorldActorModel["anim"] {
  if (actor.emote !== undefined) {
    return actor.emote > 0
      ? { name: `emote${actor.emote}`, loop: false, until: null }
      : null;
  }
  const wired = "emote" in actor.wire ? Number(actor.wire.emote) : 0;
  if (Number.isInteger(wired) && wired > 0 && actor.movement === null) {
    return { name: `emoteStatic${wired}`, loop: true, until: null };
  }
  return null;
}

function worldActorOf(
  actor: Actor,
  state: SessionState,
  lang: ActorLang,
  fighting: boolean,
): WorldActorModel {
  const hit = actorModels.get(actor);
  if (hit !== undefined && hit.lang === lang && hit.fighting === fighting) {
    return hit.model;
  }
  const model: WorldActorModel = {
    id: actor.id,
    cell: actor.cell,
    dir: actor.dir,
    look: selectActorLook(actor, lang),
    followers: selectActorFollowers(actor, lang),
    anim:
      actor.anim === null
        ? fighting
          ? null
          : emoteAnim(actor)
        : {
            name: actor.anim.name,
            loop: actor.anim.loop,
            until: actor.anim.until,
          },
    movement: actor.movement,
    label: selectActorLabel(actor, state, lang),
    addedSeq: actor.addedSeq,
  };
  actorModels.set(actor, { lang, fighting, model });
  return model;
}

/**
 * Actores del mundo de la sesión: un `WorldActorModel` por actor con `cell >= 0` (los de celda
 * `-1` se omiten), con `look`, `followers` y `label` de los selectores de `actors/` y
 * `anim` y `movement` del actor. Referencialmente estable: con el mismo `state.actors`, el mismo `lang` y el
 * mismo booleano de pelea devuelve el mismo `Map`; un actor cuyo `Actor` no cambió conserva su
 * `WorldActorModel`.
 *
 * En pelea se omiten los luchadores `dead` (revisión final del sprint 18): Demonis solo manda
 * `GA;103` al morir, nunca `GM|-id` (`Fight.java:3871-3909`), y el `dead` de `GTM` no toca
 * `actors`, así que el resultado depende también de la identidad de `fight.fighters`. La baja sale
 * como `actor.removed` en el mismo lote que el `fight.fx` con `die` y `remove`, y la vista la retiene
 * hasta el `remove` (`docs/fight-ui.md` §5).
 */
export function selectWorldActors(
  state: SessionState,
  lang: ActorLang,
): ReadonlyMap<number, WorldActorModel> {
  const fighting = state.fight !== null;
  const fighters: Fighters = state.fight?.fighters ?? null;
  const hit = actorMaps.get(state.actors);
  if (
    hit !== undefined &&
    hit.lang === lang &&
    hit.fighting === fighting &&
    hit.fighters === fighters
  ) {
    return hit.actors;
  }
  const out = new Map<number, WorldActorModel>();
  for (const actor of state.actors.values()) {
    if (actor.cell < 0) continue;
    if (fighters?.get(actor.id)?.dead === true) continue;
    out.set(actor.id, worldActorOf(actor, state, lang, fighting));
  }
  const actors = out.size === 0 ? NO_WORLD_ACTORS : out;
  actorMaps.set(state.actors, { lang, fighting, fighters, actors });
  return actors;
}

/** Mismas entradas, con los mismos objetos: se reutiliza el `Map` anterior. */
function sameActors(
  a: ReadonlyMap<number, WorldActorModel>,
  b: ReadonlyMap<number, WorldActorModel>,
): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const [id, model] of a) if (b.get(id) !== model) return false;
  return true;
}

/** Sesiones con modelo en caché (como mucho 8 héroes a la vez). */
const CACHE_LIMIT = 8;

interface CacheEntry {
  /** Objeto `state.map` del que salió el modelo (la identidad es la clave de la caché). */
  source: SessionState["map"];
  /** `state.actors`, `lang` y booleano de pelea de los que salieron los actores del modelo. */
  actorsSource: SessionState["actors"];
  /** `fight.fighters` de los que salieron los actores (los `dead` no están). */
  fightersSource: Fighters;
  lang: ActorLang | undefined;
  fighting: boolean;
  model: WorldModel;
}

const cache = new Map<SessionId, CacheEntry>();

function sameWorldMap(a: WorldMapModel, b: WorldMapModel): boolean {
  return (
    a.mapId === b.mapId &&
    a.width === b.width &&
    a.height === b.height &&
    a.cellCount === b.cellCount &&
    a.backgroundId === b.backgroundId &&
    a.cells === b.cells &&
    a.objectFrames === b.objectFrames &&
    a.objectInteractive === b.objectInteractive
  );
}

/**
 * `edges` y `markers` del modelo (sprint 29, T8): `undefined` si no hay ninguno; si tienen los
 * mismos valores que los del modelo anterior, los mismos arrays (estabilidad del modelo).
 */
function overlaysOf(
  state: SessionState,
  previous: WorldModel | undefined,
): {
  edges: readonly WorldEdge[] | undefined;
  markers: readonly WorldMarker[] | undefined;
  pins: readonly WorldCellPin[] | undefined;
} {
  const exits = selectEdgeOverlay(state);
  const prevEdges = previous?.edges;
  const edges =
    exits.length === 0
      ? undefined
      : prevEdges !== undefined && sameEdges(prevEdges, exits)
        ? prevEdges
        : exits;
  const ids = selectArchimonsterMarkers(state);
  const prevMarkers = previous?.markers;
  const markers =
    ids.length === 0
      ? undefined
      : prevMarkers !== undefined &&
          prevMarkers.length === ids.length &&
          prevMarkers.every((m, i) => m.actorId === ids[i])
        ? prevMarkers
        : ids.map(
            (actorId): WorldMarker => ({ actorId, kind: "archimonster" }),
          );
  const fresh = state.fight === null ? cellPinsOf(state) : [];
  const prevPins = previous?.pins;
  const pins =
    fresh.length === 0
      ? undefined
      : prevPins !== undefined && samePins(prevPins, fresh)
        ? prevPins
        : fresh;
  return { edges, markers, pins };
}

/**
 * Clip de las espadas de un bando (`dofus/Constants.as:269-326`, `getTeamFileFromType` sin el
 * tercer argumento, como lo llama `GameIn.onChallenge`): jugadores `0` normal, `1` ángel, `2`
 * demonio; monstruos `3` (o el de su alineación); `2` da el normal y `3` el recaudador (`4`).
 */
function fightClipOf(teamType: number, alignment: number): number {
  switch (teamType) {
    case 0:
      return alignment === 1 ? 1 : alignment === 2 ? 2 : 0;
    case 1:
      return alignment === 1 ? 1 : alignment === 2 ? 2 : 3;
    case 3:
      return 4;
    default:
      return 0;
  }
}

/** Espadas (`Gc+`) y objetos del suelo (`GDO`) del mapa, por celda (sprint 47, H19 y H25). */
function cellPinsOf(state: SessionState): WorldCellPin[] {
  const scene = state.world.mapScene;
  const pins: WorldCellPin[] = [];
  for (const flag of scene.fightFlags.values()) {
    flag.sides.forEach((side, i) => {
      pins.push({
        kind: "swords",
        cell: side.cell,
        fightId: flag.fightId,
        side: i,
        clip: fightClipOf(side.teamType, side.alignment),
      });
    });
  }
  for (const obj of scene.groundObjects.values()) {
    pins.push({
      kind: "item",
      cell: obj.cell,
      templateId: obj.templateId,
      park: obj.mode === 1,
    });
  }
  return pins.sort((a, b) => a.cell - b.cell);
}

function samePins(
  a: readonly WorldCellPin[] | undefined,
  b: readonly WorldCellPin[] | undefined,
): boolean {
  if (a === b) return true;
  // Ausente = vacío, como en `sameEdges`.
  const x = a ?? [];
  const y = b ?? [];
  if (x.length !== y.length) return false;
  return x.every((p, i) => JSON.stringify(p) === JSON.stringify(y[i]));
}

function sameEdges(
  a: readonly WorldEdge[] | undefined,
  b: readonly WorldEdge[] | undefined,
): boolean {
  if (a === b) return true;
  const x = a ?? [];
  const y = b ?? [];
  return (
    x.length === y.length &&
    x.every((e, i) => e.dir === y[i]?.dir && e.cell === y[i]?.cell)
  );
}

function sameMarkers(
  a: readonly WorldMarker[] | undefined,
  b: readonly WorldMarker[] | undefined,
): boolean {
  if (a === b) return true;
  const x = a ?? [];
  const y = b ?? [];
  return (
    x.length === y.length &&
    x.every((m, i) => m.actorId === y[i]?.actorId && m.kind === y[i]?.kind)
  );
}

function buildWorldMap(state: SessionState): WorldMapModel | null {
  const grid = selectMapGrid(state);
  if (grid === null || grid.error !== undefined) return null;
  return {
    mapId: grid.id,
    width: grid.width,
    height: grid.height,
    cellCount: grid.cellCount,
    backgroundId: grid.backgroundId,
    cells: grid.cells,
    objectFrames: grid.objectFrames,
    objectInteractive: grid.objectInteractive,
  };
}

/**
 * `heroTeam` del modelo (sprint 20, T8): el de `options` con el personaje de la sesión. Devuelve
 * `previous` si tiene los mismos valores (mismo conjunto por identidad), para no romper la
 * estabilidad del modelo; `undefined` sin opción.
 */
function heroTeamOf(
  state: SessionState,
  options: WorldModelOptions | undefined,
  previous: WorldHeroTeam | null | undefined,
): WorldHeroTeam | undefined {
  const option = options?.heroTeam;
  if (option === undefined) return undefined;
  const ownId = state.character?.id ?? null;
  if (
    previous != null &&
    previous.graphics === option.graphics &&
    previous.characterIds === option.characterIds &&
    previous.ownId === ownId
  ) {
    return previous;
  }
  return {
    graphics: option.graphics,
    characterIds: option.characterIds,
    ownId,
  };
}

/**
 * `{ sessionId, map }` con `map` construido desde `selectMapGrid(state)`. Referencialmente
 * estable: si `state.sessionId` y `state.map` son los mismos objetos que en la llamada anterior,
 * devuelve el mismo `WorldModel` (misma identidad), para que el renderer no reconstruya nada.
 * Si `state.map` es un objeto nuevo (p. ej. tras `GDK`) pero el modelo resultante comparte todas
 * las referencias, también se devuelve el anterior.
 *
 * Sprint 13 (T3): `actors = selectWorldActors(state, lang)` con `lang`, y vacío sin él (bot,
 * tests del mapa). La caché pasa a depender también de `state.actors`, de `lang` y del booleano
 * de pelea; la regla de estabilidad se extiende: mismo mapa y mismo `Map` de actores, mismo
 * `WorldModel`.
 *
 * Sprint 18 (T1): `fight = selectWorldFight(state, options)` (`docs/fight-ui.md` §4); la
 * estabilidad exige además el mismo `WorldFightModel`.
 */
export function selectWorldModel(
  state: SessionState,
  lang?: ActorLang,
  options?: WorldModelOptions,
): WorldModel {
  const fighting = state.fight !== null;
  const fightersSource: Fighters = state.fight?.fighters ?? null;
  const fight = selectWorldFight(state, options);
  const cached = cache.get(state.sessionId);
  const team = heroTeamOf(state, options, cached?.model.heroTeam);
  const overlays = overlaysOf(state, cached?.model);
  if (
    cached !== undefined &&
    cached.source === state.map &&
    cached.actorsSource === state.actors &&
    (lang === undefined || cached.fightersSource === fightersSource) &&
    cached.lang === lang &&
    cached.model.fight === fight &&
    cached.model.heroTeam === team &&
    cached.model.edges === overlays.edges &&
    cached.model.markers === overlays.markers &&
    cached.model.pins === overlays.pins &&
    (lang === undefined || cached.fighting === fighting)
  ) {
    return cached.model;
  }
  const map = buildWorldMap(state);
  const prev = cached?.model;
  const fresh =
    lang === undefined ? NO_WORLD_ACTORS : selectWorldActors(state, lang);
  const actors =
    prev !== undefined && sameActors(prev.actors, fresh) ? prev.actors : fresh;
  const sameMap =
    prev !== undefined &&
    (map === null
      ? prev.map === null
      : prev.map !== null && sameWorldMap(prev.map, map));
  const model: WorldModel =
    prev !== undefined &&
    sameMap &&
    actors === prev.actors &&
    fight === prev.fight &&
    team === prev.heroTeam &&
    overlays.edges === prev.edges &&
    overlays.markers === prev.markers &&
    overlays.pins === prev.pins
      ? prev
      : {
          sessionId: state.sessionId,
          map: prev !== undefined && sameMap ? prev.map : map,
          actors,
          fight,
          ...(team === undefined ? {} : { heroTeam: team }),
          ...(overlays.edges === undefined ? {} : { edges: overlays.edges }),
          ...(overlays.markers === undefined
            ? {}
            : { markers: overlays.markers }),
          ...(overlays.pins === undefined ? {} : { pins: overlays.pins }),
        };
  cache.delete(state.sessionId);
  cache.set(state.sessionId, {
    source: state.map,
    actorsSource: state.actors,
    fightersSource,
    lang,
    fighting,
    model,
  });
  if (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next();
    if (!oldest.done) cache.delete(oldest.value);
  }
  return model;
}

function effectiveFrame(map: WorldMapModel, cell: number): number {
  return map.objectFrames.get(cell) ?? 1;
}

function effectiveInteractive(map: WorldMapModel, cell: number): boolean {
  return (
    map.objectInteractive.get(cell) ??
    map.cells[cell]?.layerObject2Interactive === 1
  );
}

function bySeq(a: WorldActorModel, b: WorldActorModel): number {
  return a.addedSeq - b.addedSeq || a.id - b.id;
}

/** Movimiento ya convertido a carrera, por identidad del original (gráficos `light`). */
const runMovements = new WeakMap<ActorMovement, ActorMovement>();

/** El mismo camino en modo `run`, con su línea de tiempo recalculada si hay rejilla. */
function asRun(
  movement: ActorMovement,
  map: WorldMapModel | null,
): ActorMovement {
  const hit = runMovements.get(movement);
  if (hit !== undefined) return hit;
  const from = movement.timeline.steps[0]?.from;
  const run: ActorMovement = {
    ...movement,
    mode: "run",
    timeline:
      map === null
        ? movement.timeline
        : movementTimeline(map, movement.cells, {
            mode: "run",
            mounted: movement.mounted,
            ...(from === undefined ? {} : { from }),
          }),
  };
  runMovements.set(movement, run);
  return run;
}

/**
 * Gráficos del seguimiento (sprint 20, T8; `docs/heroes.md` §13.9), fuera de pelea y solo para
 * los héroes del equipo: `light` los hace correr; `performance` coloca a los otros héroes (no al
 * personaje de la sesión) directamente en su celda final (`actor.moved` con `null`).
 */
function teamMovement(
  model: WorldModel,
  id: number,
  movement: ActorMovement | null,
): ActorMovement | null {
  const team = model.heroTeam;
  if (
    team == null ||
    movement === null ||
    model.fight !== null ||
    !team.characterIds.has(id)
  ) {
    return movement;
  }
  if (team.graphics === "performance" && id !== team.ownId) return null;
  if (team.graphics === "light" && movement.mode === "walk") {
    return asRun(movement, model.map);
  }
  return movement;
}

/** Diferencias de actores (sin `map.replaced`): removed por id, changed y added por `addedSeq`. */
function diffActors(prev: WorldModel, next: WorldModel): WorldDiff[] {
  const removed: number[] = [];
  const changed: WorldActorModel[] = [];
  const moved: Array<{ id: number; movement: WorldActorModel["movement"] }> =
    [];
  const animated: Array<{ id: number; anim: WorldActorModel["anim"] }> = [];
  const added: WorldActorModel[] = [];
  for (const id of prev.actors.keys()) {
    if (!next.actors.has(id)) removed.push(id);
  }
  for (const [id, actor] of next.actors) {
    const before = prev.actors.get(id);
    if (before === undefined) added.push(actor);
    else if (before !== actor) {
      changed.push(actor);
      if (before.movement !== actor.movement) {
        moved.push({ id, movement: teamMovement(next, id, actor.movement) });
      }
      if (!sameAnim(before.anim, actor.anim)) {
        animated.push({ id, anim: actor.anim });
      }
    }
  }
  const order = (id: number): number => next.actors.get(id)?.addedSeq ?? 0;
  return [
    ...removed
      .sort((x, y) => x - y)
      .map((id): WorldDiff => ({ kind: "actor.removed", id })),
    ...changed
      .sort(bySeq)
      .map((actor): WorldDiff => ({ kind: "actor.changed", actor })),
    ...moved
      .sort((a, b) => order(a.id) - order(b.id) || a.id - b.id)
      .map(
        (m): WorldDiff => ({
          kind: "actor.moved",
          id: m.id,
          movement: m.movement,
        }),
      ),
    ...animated
      .sort((a, b) => order(a.id) - order(b.id) || a.id - b.id)
      .map((m): WorldDiff => ({ kind: "actor.anim", id: m.id, anim: m.anim })),
    ...added
      .sort(bySeq)
      .map((actor): WorldDiff => ({ kind: "actor.added", actor })),
  ];
}

function sameAnim(a: WorldActorModel["anim"], b: WorldActorModel["anim"]) {
  if (a === b) return true;
  if (a === null || b === null) return false;
  return a.name === b.name && a.loop === b.loop && a.until === b.until;
}

/**
 * Diferencias de superposiciones (sprint 29, T8): `overlay.edges` y `overlay.markers` si cambian
 * sus valores (ausente = vacío).
 */
function diffOverlays(prev: WorldModel, next: WorldModel): WorldDiff[] {
  const out: WorldDiff[] = [];
  if (!sameEdges(prev.edges, next.edges)) {
    out.push({ kind: "overlay.edges", edges: next.edges ?? [] });
  }
  if (!sameMarkers(prev.markers, next.markers)) {
    out.push({ kind: "overlay.markers", markers: next.markers ?? [] });
  }
  if (!samePins(prev.pins, next.pins)) {
    out.push({ kind: "overlay.pins", pins: next.pins ?? [] });
  }
  return out;
}

function replaced(next: WorldModel): WorldDiff[] {
  return [
    { kind: "map.replaced", map: next.map },
    ...[...next.actors.values()]
      .sort(bySeq)
      .map((actor): WorldDiff => ({ kind: "actor.added", actor })),
    // Sprint 29: el `map.replaced` borra las superposiciones; solo se mandan si hay alguna.
    ...diffOverlays({ ...next, edges: [], markers: [], pins: [] }, next),
    // Sprint 18: la escena nueva lleva su pelea, sin los comandos ya pasados (V2).
    ...(next.fight === null
      ? []
      : [{ kind: "fight.model", fight: next.fight } satisfies WorldDiff]),
  ];
}

/** Diferencias de pelea (sprint 18, `docs/fight-ui.md` §4): `fight.model` y después `fight.fx`. */
function diffFight(prev: WorldModel, next: WorldModel): WorldDiff[] {
  const a = prev.fight;
  const b = next.fight;
  if (a === b) return [];
  if (b === null) return [{ kind: "fight.model", fight: null }];
  const out: WorldDiff[] = [];
  if (a === null || !sameFightScene(a, b)) {
    out.push({ kind: "fight.model", fight: b });
  }
  const fx = newFxCommands(a, b);
  if (fx !== null) out.push({ kind: "fight.fx", ...fx });
  return out;
}

/**
 * Diferencias de `prev` a `next`. `[]` si son el mismo objeto. `[map.replaced]` si cambia la
 * sesión, si uno de los dos `map` es `null` y el otro no, o si cambia `mapId` o la referencia de
 * `cells`; detrás, un `actor.added` por cada actor del modelo nuevo en orden de `addedSeq` (el
 * `map.replaced` quita todos los actores de la escena). Si no, un `map.objectFrame` por celda cuya
 * entrada de `GDF` (presencia o valor) o interactividad efectiva cambian, en orden de id de celda
 * creciente, y después los de actores: `actor.removed` (id creciente), `actor.changed` y
 * `actor.added` (por `addedSeq`). La presencia cuenta: una entrada nueva con frame 1 hace
 * `gotoAndStop(1)` y fija el frame de un `random_variant` o un `anim_loop` (README de
 * `@dc/world`, §4, §5 y §15.2). Sprint 18: al final, `fight.model` y `fight.fx` (`diffFight`; tras un
 * `map.replaced`, solo `fight.model` de la pelea nueva, sin comandos: V2 de `docs/fight-ui.md`).
 */
export function diffWorld(prev: WorldModel, next: WorldModel): WorldDiff[] {
  if (prev === next) return [];
  const a = prev.map;
  const b = next.map;
  if (prev.sessionId !== next.sessionId || (a === null) !== (b === null)) {
    return replaced(next);
  }
  if (a === null || b === null) {
    return [
      ...diffActors(prev, next),
      ...diffOverlays(prev, next),
      ...diffFight(prev, next),
    ];
  }
  if (a.mapId !== b.mapId || a.cells !== b.cells) return replaced(next);
  const cells = new Set<number>([
    ...a.objectFrames.keys(),
    ...a.objectInteractive.keys(),
    ...b.objectFrames.keys(),
    ...b.objectInteractive.keys(),
  ]);
  const diffs: WorldDiff[] = [];
  for (const cell of [...cells].sort((x, y) => x - y)) {
    const frame = effectiveFrame(b, cell);
    const interactive = effectiveInteractive(b, cell);
    if (
      a.objectFrames.get(cell) === b.objectFrames.get(cell) &&
      interactive === effectiveInteractive(a, cell)
    ) {
      continue;
    }
    const known = b.objectInteractive.get(cell);
    diffs.push(
      known === undefined
        ? { kind: "map.objectFrame", cell, frame }
        : { kind: "map.objectFrame", cell, frame, interactive: known },
    );
  }
  return [
    ...diffs,
    ...diffActors(prev, next),
    ...diffOverlays(prev, next),
    ...diffFight(prev, next),
  ];
}
