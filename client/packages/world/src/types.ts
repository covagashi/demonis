/**
 * Contrato del mundo (C7 con las ampliaciones del sprint 12). El modelo (`WorldModel`,
 * `WorldMapModel`, `WorldDiff`) vive en `@dc/game-core` porque lo producen sus selectores; aquí se
 * reexporta y se añade lo propio de la vista. Semántica: `packages/world/README.md`.
 */

import type {
  SpellFxLibrary,
  SpriteLibrary,
  TileLibrary,
} from "@dc/assets-runtime";
import type { Container } from "pixi.js";

export type {
  ActorLabel,
  ActorLook,
  CreatureResolver,
  CreatureSource,
  CreatureSprite,
  FollowerLook,
  FxCommand,
  MountLook,
  ResolvedAccessory,
  WorldActorAnim,
  WorldActorModel,
  WorldDiff,
  WorldFightModel,
  WorldFxBatch,
  WorldMapModel,
  WorldModel,
} from "@dc/game-core";

import type { CreatureResolver, WorldDiff, WorldModel } from "@dc/game-core";

/**
 * Capa de una marca de celdas en pelea (sprint 18, ampliación de C7). `zone` (500), `select`
 * (600) y `pointer` (700) son las del README; una celda con objeto de capa 2 y `movement > 1`
 * se pinta en `object2` con `zIndex = celda*100 + 2` (lo decide la vista, no quien la pide).
 */
export type HighlightLayer = "zone" | "select" | "pointer";

/**
 * Marca de celdas (`docs/fight-ui.md` §3). `key` identifica la marca (`placement.team0`,
 * `move.reach`, `spell.zone`...): `setHighlights` sustituye las de la misma `key` y una lista
 * vacía de `cells` la borra. `color` `0xRRGGBB`, `alpha` en `[0, 1]`.
 */
export interface CellHighlight {
  key: string;
  layer: HighlightLayer;
  cells: readonly number[];
  color: number;
  alpha: number;
}

/** Cursor del lienzo en pelea: normal, hechizo elegido o lanzamiento imposible. */
export type WorldCursor = "default" | "spell" | "forbidden";

/**
 * Estado del secuenciador de efectos de la vista (`FxSequencer`, T4; `docs/fight-ui.md` §5).
 * Solo de pantalla: nunca envía nada al servidor.
 */
export interface WorldFx {
  /** `true` si la cola está vacía y no hay nada bloqueando. */
  idle(): boolean;
  /** Avisa cada vez que la cola se vacía; devuelve la baja. */
  onDrained(cb: () => void): () => void;
}

export interface WorldViewOptions {
  /** `false` deja todo en su frame inicial (capturas y tests visuales). */
  animate: boolean;
  /** Estado inicial de la rejilla (oculta por defecto en la app). */
  showGrid: boolean;
  assets: TileLibrary;
  /**
   * Biblioteca de sprites (sprint 13). Sin ella los actores no se dibujan (solo la usan los tests y
   * el arnés del mapa del sprint 12); la app siempre la pasa.
   */
  sprites?: SpriteLibrary;
  /** Nombres de todos los actores siempre visibles; por defecto `false` (como el Flash). */
  showAllNames?: boolean;
  /** Dibujar todos los monstruos de cada grupo; por defecto `false` (como el Flash). */
  viewAllMonstersInGroup?: boolean;
  /**
   * Reloj de la sesión (`Clock.now`, sprint 14), el mismo en que se marca `ActorMovement.startedAt`:
   * con él una escena reconstruida a mitad de movimiento dibuja al actor donde va. Por defecto
   * `Date.now` (el `systemClock`).
   */
  now?: () => number;
  /**
   * Regla del modo Criaturas (sprint 18): `creatureFor` de `@dc/assets-runtime`. Opcional (el
   * sprint la daba obligatoria, `docs/fight-ui.md` §11): sin ella el modo Criaturas no cambia
   * ningún sprite. La app siempre la pasa.
   */
  creatures?: CreatureResolver;
  /**
   * Efectos de hechizo (sprint 18, T3/T4): `createSpellFxLibrary`. Sin ella, todo `spell`/`visual`
   * usa el efecto genérico.
   */
  spellFx?: SpellFxLibrary;
}

/** Opciones de actores que se pueden cambiar en caliente (`setActorOptions`). */
export interface ActorOptions {
  showAllNames: boolean;
  viewAllMonstersInGroup: boolean;
}

/**
 * Evento de la línea de tiempo de un actor (sprint 13): `end` es el punto de impacto
 * (`GAC.applyEnd`, lo usa el sprint 18) y `sound` el id de `SOMA.playSound` tal cual (lo
 * reproduce el sprint 30). Con `animate: false` no se emite ninguno.
 */
export interface ActorAnimEvent {
  actorId: number;
  /** Animación base en minúsculas, sin dirección. */
  anim: string;
  type: "end" | "sound";
  /** Solo en `sound`. */
  soundId?: string;
}

export type WorldEventName =
  | "cellClick"
  | "cellHover"
  | "actorClick"
  | "actorHover"
  | "objectClick"
  /** Sprint 18: arrastre con el izquierdo soltado en otra celda (`from` = origen). */
  | "dragDrop";

export interface WorldEvent {
  /** Celda bajo el puntero (`pickCell` dentro de la máscara), o `null`. */
  cellId: number | null;
  /** `layerObject2Num` del objeto, solo en `objectClick`. */
  gfxId?: number;
  /** Solo en `actorClick` y `actorHover` (sprint 13), y en `dragDrop` si se suelta sobre un actor. */
  actorId?: number;
  /** Solo en `dragDrop` (sprint 18): celda y actor donde empezó el arrastre. */
  from?: { cellId: number | null; actorId?: number };
  /** 0 izquierdo, 1 central, 2 derecho (`PointerEvent.button`); 0 en los `*Hover`. */
  button: 0 | 1 | 2;
  shift: boolean;
  ctrl: boolean;
  /** Px CSS relativos a la esquina superior izquierda del lienzo. */
  screen: { x: number; y: number };
  /** Px de Flash en el espacio del mapa (origen = centro de la celda 0 a nivel 7). */
  world: { x: number; y: number };
}

export interface WorldView {
  /** Crea la aplicación Pixi y su lienzo dentro de `canvasParent` (lo ocupa entero). */
  mount(canvasParent: HTMLElement): Promise<void>;
  /**
   * Destruye la escena anterior y construye la de `model` (al cambiar de héroe o de mapa). No
   * pide nada al servidor. La construcción es asíncrona (carga de texturas): ver `sceneReady`.
   */
  showSession(model: WorldModel): void;
  /** Cambio incremental sobre la escena actual (o sobre el modelo pendiente si aún se construye). */
  apply(diff: WorldDiff): void;
  on(event: WorldEventName, cb: (e: WorldEvent) => void): () => void;
  setGridVisible(on: boolean): void;
  /** Zoom de usuario en `[1, 3]` sobre el ajuste; se recorta al intervalo. */
  setZoom(z: number): void;
  /**
   * Destella celdas en la capa `select` (sprint 14): rombo blanco al 50 % con borde blanco de 2 px
   * que se desvanece en 1500 ms. `"trigger"` = celdas de salida (tecla `A`).
   */
  flashCells(cells: number[], kind: "trigger"): void;
  /** Cambia `showAllNames` o `viewAllMonstersInGroup` sin reconstruir el mapa (sprint 13). */
  setActorOptions(options: Partial<ActorOptions>): void;
  /** Eventos `end` y `sound` de las animaciones de actores (sprint 13). */
  onActorAnimEvent(cb: (e: ActorAnimEvent) => void): () => void;
  /**
   * Resuelve cuando la escena del último `showSession` (o `map.replaced`) está construida y con
   * sus texturas; si llega otro antes, espera a ese.
   */
  sceneReady(): Promise<void>;
  /**
   * Sprint 18: marcas de celdas de pelea. Cada elemento sustituye a la marca de su `key`; las
   * demás `key` siguen como estaban. `showSession`, `map.replaced` y `fight.model` con
   * `null` las borran todas.
   */
  setHighlights(list: readonly CellHighlight[]): void;
  /** Sprint 18: cursor del lienzo (`default` al reconstruir la escena). */
  setCursor(kind: WorldCursor): void;
  /** Sprint 18: secuenciador de efectos de pelea (`docs/fight-ui.md` §5). */
  readonly fx: WorldFx;
  destroy(): void;
}

/** Nombre de cada contenedor de capa, de abajo arriba (README, «Capas»). */
export type WorldLayerName =
  | "ground"
  | "object1"
  | "grid"
  | "zone"
  | "select"
  | "pointer"
  | "object2"
  | "overlay";

/**
 * Contenedores de capa de la escena actual. Interno del paquete (no se exporta en `index.ts`):
 * lo devuelve `MapRenderer.layers()` y lo usan los renderers de actores (sprint 13) y de pelea
 * (sprint 18) para añadir hijos sin tocar `MapRenderer`.
 */
export type WorldLayers = Readonly<Record<WorldLayerName, Container>>;
