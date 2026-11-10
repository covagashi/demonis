/**
 * Modelo del mundo que consume `@dc/world` (contrato C7, ampliación del sprint 12). Vive en
 * `game-core` porque lo producen sus selectores (`selectWorldModel`, `diffWorld`) y `game-core`
 * no puede importar `@dc/world` (dependency-cruiser); `@dc/world` lo reexporta en
 * `packages/world/src/types.ts`. Solo datos: sin Pixi, sin DOM, sin paquetes de red.
 *
 * Semántica completa (qué frame e interactividad tiene cada objeto, qué se dibuja):
 * `packages/world/README.md`, secciones «Modelo» y «Colocación».
 */

import type {
  ActorLabel,
  ActorLook,
  ActorMovement,
  FollowerLook,
} from "../actors/types";
import type { CellData } from "../rules/mapdata";
import type { FightPhase, FightTeam } from "../state/fight";
import type { SessionId } from "../transport";

/**
 * Lo que el renderer necesita de un mapa con rejilla. Se construye a partir de
 * `MapHeader & MapGridData` reutilizando sus referencias (`cells`, `objectFrames`,
 * `objectInteractive`): dos modelos del mismo estado comparten identidad.
 */
export interface WorldMapModel {
  mapId: number;
  width: number;
  height: number;
  /** `cells.length` (en mapas irregulares, mayor que `cellCountFor(width, height)`). */
  cellCount: number;
  /** `0` = sin fondo pintado. */
  backgroundId: number;
  /** Índice = id de celda (del sprint 11). */
  cells: ReadonlyArray<CellData>;
  /**
   * Frame de `GDF` por celda, 1-based y crudo: puede traer celdas sin objeto de capa 2 (el
   * renderer las ignora). Sin entrada = frame 1.
   */
  objectFrames: ReadonlyMap<number, number>;
  /**
   * Interactividad de `GDF` por celda. Sin entrada = el bit `layerObject2Interactive` de la
   * celda.
   */
  objectInteractive: ReadonlyMap<number, boolean>;
}

/** Animación forzada de un actor (`name` en minúsculas, sin dirección). */
export interface WorldActorAnim {
  name: string;
  loop: boolean;
  until: number | null;
}

/**
 * Actor tal como lo dibuja `@dc/world` (sprint 13). Lo construye `selectWorldModel` a partir de
 * `Actor` con el lang; dos modelos del mismo estado comparten los objetos de los actores que no
 * cambian (identidad estable: `diffWorld` compara por identidad).
 */
export interface WorldActorModel {
  id: number;
  /** Celda vigente; `-1` = aún sin resolver (no se dibuja). */
  cell: number;
  dir: number;
  look: ActorLook;
  followers: readonly FollowerLook[];
  /**
   * Animación forzada por una acción (`GA...;501`, sprint 14), o `null` = `static`. `name` va en
   * minúsculas y sin dirección; `until` en ms del reloj de la sesión (`null` = sin fin).
   */
  anim: WorldActorAnim | null;
  /**
   * Movimiento en curso o el último terminado (sprint 14); `null` si nunca se movió. `cell` ya es
   * la celda final: la vista dibuja al actor donde `positionAt` dice, con `options.now()`.
   */
  movement: ActorMovement | null;
  label: ActorLabel | null;
  addedSeq: number;
}

/**
 * Estado del mundo de una sesión. `map = null` mientras no hay rejilla (antes del `GDM`
 * completo, o si no se pudo decodificar). `actors` existe aunque `map` sea `null` (los `GM`
 * pueden llegar antes de que la escena esté construida); vacío hasta el sprint 13 T3.
 */
export interface WorldModel {
  sessionId: SessionId;
  map: WorldMapModel | null;
  actors: ReadonlyMap<number, WorldActorModel>;
  /** Sprint 18: escena de pelea de la sesión; `null` fuera de pelea (`docs/fight-ui.md` §4). */
  fight: WorldFightModel | null;
  /**
   * Sprint 20 (T8): gráficos del seguimiento a pie (`docs/heroes.md` §13.9). Ausente o `null`
   * fuera del modo Héroes; `diffWorld` lo lee del modelo nuevo.
   */
  heroTeam?: WorldHeroTeam | null;
  /**
   * Sprint 29 (T8, ampliación de C7): salidas de borde de Demonis (`YEM`, `selectEdgeOverlay`),
   * una por celda; la dirección puede repetirse. Ausente = ninguna (en pelea, sin `YEM` o con el
   * `YEM` de otro mapa).
   */
  edges?: readonly WorldEdge[];
  /**
   * Sprint 29 (T8, ampliación de C7): marcas sobre actores (grupos de archimonstruos de `YAM`,
   * `selectArchimonsterMarkers`), por `actorId` creciente. Ausente = ninguna (siempre en pelea).
   */
  markers?: readonly WorldMarker[];
  /**
   * Sprint 47 (H19, H25): espadas de las peleas del mapa (`Gc+`, una por bando) y objetos del suelo
   * o del cercado (`GDO`), por celda creciente. Ausente = ninguno (siempre en pelea).
   */
  pins?: readonly WorldCellPin[];
}

/** Marca en una celda del mapa (sprint 47): espadas de una pelea u objeto del suelo. */
export type WorldCellPin =
  | {
      readonly kind: "swords";
      readonly cell: number;
      readonly fightId: number;
      /** Bando de las espadas: `0` o `1` (`Gc+`). */
      readonly side: number;
      /**
       * Clip del Flash para el bando (`clips/sprites/<clip>.swf`, `getTeamFileFromType` de
       * `dofus/Constants.as:269-326`; sprint 50, T5).
       */
      readonly clip: number;
    }
  | {
      readonly kind: "item";
      readonly cell: number;
      readonly templateId: number;
      /** Objeto del cercado (`GDO` modo 1). */
      readonly park: boolean;
    };

/** Borde del mapa (mismos valores que `EdgeDir` de `@dc/protocol`; copia para no importar red). */
export type WorldEdgeDir = "left" | "right" | "top" | "bottom";

/** Salida de borde: franja en el borde `dir` y sol en la celda `cell` (sprint 29, T8). */
export interface WorldEdge {
  readonly dir: WorldEdgeDir;
  readonly cell: number;
}

/** Marca dibujada sobre la cabeza de un actor (sprint 29, T8). */
export interface WorldMarker {
  readonly actorId: number;
  readonly kind: "archimonster";
}

/** Mismos valores que `FollowGraphics` (`heroes/types.ts`); copia local para no crear un ciclo. */
export type WorldFollowGraphics =
  | "complete"
  | "light"
  | "performance"
  | "legacy";

/**
 * Gráficos del seguimiento en la vista de una sesión. `light`: los héroes del equipo
 * (`characterIds`) siempre corren; `performance`: los movimientos de los otros héroes (todos
 * menos `ownId`, el personaje de la sesión) se pintan como colocación directa en la celda final.
 * Solo fuera de pelea.
 */
export interface WorldHeroTeam {
  readonly graphics: WorldFollowGraphics;
  readonly characterIds: ReadonlySet<number>;
  readonly ownId: number | null;
}

/**
 * Orden de presentación de la pelea (sprint 18, ampliación de C7). Lo produce
 * `fightFxCommands` (T2) a partir de los `FightEvent` del núcleo y lo consume el `FxSequencer` de
 * `@dc/world` (T4). Vive en `game-core` porque lo produce un selector y `game-core` no puede
 * importar `@dc/world`; `@dc/world` lo reexporta. Reglas de bloqueo: `docs/fight-ui.md` §5.
 *
 * - `spell`: efecto de `GA;300` (`gfx` = carpeta de `spells/<gfx>/`, en texto); `casterAnim` =
 *   `anim<n>`, la lista `a~b` o `null` (`-1`/`-2`). Bloquea hasta `end` del efecto o 20000 ms.
 * - `visual`: efecto de `GA;208`/`228`.
 * - `casterAnim`: animación de un actor (arma, golpe, muerte) que bloquea `blockMs`.
 * - `points`: número flotante (`" -12"`, `"+8"`); no bloquea, cola propia por actor.
 * - `bubble` y `extraClip`: no bloquean.
 * - `slide` (bloquea su línea de tiempo), `teleport` (0 ms), `remove` (quita el actor de la escena).
 */
export type FxCommand =
  | {
      kind: "spell";
      casterId: number;
      casterCell: number;
      cell: number;
      gfx: string;
      level: number;
      displayType: number;
      casterAnim: string | readonly string[] | null;
      inFront: boolean;
    }
  | {
      kind: "visual";
      casterId: number;
      cell: number;
      gfx: string;
      level: number;
      displayType: number;
    }
  | { kind: "casterAnim"; actorId: number; anim: string; blockMs: number }
  | {
      kind: "points";
      actorId: number;
      text: string;
      style: "damage" | "heal" | "ap" | "mp";
    }
  | { kind: "bubble"; actorId: number; text: string; durationMs: number }
  | {
      kind: "extraClip";
      actorId: number;
      clip: "critical" | "turn";
      durationMs: number;
    }
  | { kind: "slide"; actorId: number; cell: number }
  | { kind: "teleport"; actorId: number; cell: number }
  | { kind: "remove"; actorId: number }
  /**
   * Bandera de `clips/flag.swf` en `cell` (`Gf`, sprint 50 H43; `Game.as:onFlag`). No bloquea;
   * `actorId` es quien la puso.
   */
  | { kind: "cellMark"; actorId: number; cell: number; durationMs: number };

/** Comandos de un `FightEvent` (su `seq`); `commands` puede ir vacío. */
export interface WorldFxBatch {
  seq: number;
  commands: readonly FxCommand[];
}

/**
 * Lo que el modo Criaturas necesita de un luchador (`docs/fight-ui.md` §8). Lo calcula
 * `selectWorldModel` con el `FighterState` y el `ActorWire` del actor; `creatureFor` (T3, en
 * `@dc/assets-runtime`) lo traduce a sprite.
 *
 * - `character`: luchador `player` (id >= 0) que no es invocación, con su `classId`.
 * - `monster`: luchador `monster` que no es invocación, con su plantilla.
 * - `none`: invocaciones, dobles, recaudadores, prismas y luchadores sin actor (sin cambio).
 */
export type CreatureSource =
  | { kind: "character"; classId: number }
  | { kind: "monster"; templateId: number }
  | { kind: "none" };

/** Sprite que sustituye al luchador: `sprites/<gfx>/` o `creatures/<gfx>/` (C6, sprint 18). */
export interface CreatureSprite {
  kind: "sprite" | "creature";
  gfx: number;
}

/** Regla del modo Criaturas: la implementa `creatureFor` de `@dc/assets-runtime` (T3). */
export type CreatureResolver = (
  source: CreatureSource,
) => CreatureSprite | null;

/**
 * Escena de pelea de una sesión (ampliación de C7, sprint 18; `docs/fight-ui.md` §4). La
 * construye `selectWorldModel`; datos planos y referencialmente estables (con el mismo
 * contenido, los mismos `Map`/`Set`).
 *
 * Los cinco primeros campos son los del sprint; los demás son desviaciones anotadas en
 * `docs/fight-ui.md` §11 (los necesita la vista y no tiene otra fuente: no ve `SessionState`).
 */
export interface WorldFightModel {
  /** Equipo de cada luchador, vivo o muerto (clave = id de actor). */
  teams: ReadonlyMap<number, FightTeam>;
  /** Luchadores con marca de listo (`GR1`); vacío fuera de la colocación. */
  ready: ReadonlySet<number>;
  /** Luchadores invisibles para este cliente (`GA;150`). */
  hidden: ReadonlySet<number>;
  /** Círculos de equipo bajo los luchadores: `true` desde `GS` (fase `active`). */
  showTeamCircles: boolean;
  /** Modo Criaturas (`settings.fight.creatures`). Solo cambia el sprite (V5). */
  creatures: boolean;
  /** `FightState.fightKey`: separa dos peleas seguidas (los `seq` vuelven a empezar). */
  fightKey: string;
  phase: FightPhase;
  /** `selectPlayedId`: un invisible se ve al 40 % si es el jugado o de su equipo. */
  playedId: number | null;
  /** Equipo del jugado; `null` si aún no tiene luchador. */
  playedTeam: FightTeam | null;
  /** Origen del sprite de criatura por luchador (para `CreatureResolver`). */
  sources: ReadonlyMap<number, CreatureSource>;
  /** `FightState.eventSeq`: último `seq` asignado. */
  lastSeq: number;
  /**
   * Comandos de los eventos retenidos, en orden de `seq`. Los consume `diffWorld` (`fight.fx`);
   * `showSession` no los reproduce nunca (V2).
   */
  fx: readonly WorldFxBatch[];
}

/**
 * Cambios incrementales entre dos `WorldModel` de la misma sesión, en el orden en que se
 * aplican. `diffWorld` emite `map.replaced` como mucho una vez y, en ese caso, primero; detrás
 * solo van los `actor.added` de todos los actores del modelo nuevo (en orden de `addedSeq`): el
 * `map.replaced` quita todos los actores de la escena (sprint 13). Sin `map.replaced`, primero
 * los `map.objectFrame` (celda creciente) y después los de actores: `actor.removed` (id
 * creciente), `actor.changed` y `actor.added` (los dos en orden de `addedSeq`).
 */
export type WorldDiff =
  | { kind: "map.replaced"; map: WorldMapModel | null }
  | {
      kind: "map.objectFrame";
      cell: number;
      /** Frame efectivo tras el cambio (1 si la celda ya no tiene entrada). */
      frame: number;
      /** Presente solo si el nuevo modelo tiene entrada de interactividad para la celda. */
      interactive?: boolean;
    }
  | { kind: "actor.added"; actor: WorldActorModel }
  | { kind: "actor.removed"; id: number }
  /** Mismo id, otro objeto: apariencia, celda (sin animación), dirección o etiqueta. */
  | { kind: "actor.changed"; actor: WorldActorModel }
  /** Sprint 14: el actor tiene un movimiento nuevo (va detrás de su `actor.changed`). */
  | { kind: "actor.moved"; id: number; movement: ActorMovement | null }
  /** Sprint 14: animación forzada nueva o terminada (va detrás de su `actor.changed`). */
  | { kind: "actor.anim"; id: number; anim: WorldActorAnim | null }
  /**
   * Sprint 18: escena de pelea nueva o cambiada (cualquier campo salvo `lastSeq` y `fx`). Va
   * detrás de los de actores; `null` = fin de la pelea en la escena.
   */
  | { kind: "fight.model"; fight: WorldFightModel | null }
  /**
   * Sprint 29 (T8): salidas de borde nuevas (lista completa; vacía = ninguna). Van detrás de los
   * de actores y antes de los de pelea; tras un `map.replaced`, solo si el modelo nuevo tiene alguna.
   */
  | { kind: "overlay.edges"; edges: readonly WorldEdge[] }
  /** Sprint 29 (T8): marcas sobre actores nuevas (lista completa; vacía = ninguna), como `overlay.edges`. */
  | { kind: "overlay.markers"; markers: readonly WorldMarker[] }
  | { kind: "overlay.pins"; pins: readonly WorldCellPin[] }
  /**
   * Sprint 18: comandos de los eventos con `seq` mayor que el `lastSeq` del modelo anterior (misma
   * `fightKey`), concatenados en orden de `seq`; `fromSeq` = primer `seq` incluido. Va el último y
   * solo si hay algún comando.
   */
  | { kind: "fight.fx"; fromSeq: number; commands: readonly FxCommand[] };
