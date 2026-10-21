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
  | { kind: "actor.anim"; id: number; anim: WorldActorAnim | null };
