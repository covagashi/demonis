/**
 * Contrato del mundo (C7 con las ampliaciones del sprint 12). El modelo (`WorldModel`,
 * `WorldMapModel`, `WorldDiff`) vive en `@dc/game-core` porque lo producen sus selectores; aquí se
 * reexporta y se añade lo propio de la vista. Semántica: `packages/world/README.md`.
 */

import type { SpriteLibrary, TileLibrary } from "@dc/assets-runtime";
import type { Container } from "pixi.js";

export type {
  ActorLabel,
  ActorLook,
  FollowerLook,
  MountLook,
  ResolvedAccessory,
  WorldActorAnim,
  WorldActorModel,
  WorldDiff,
  WorldMapModel,
  WorldModel,
} from "@dc/game-core";

import type { WorldDiff, WorldModel } from "@dc/game-core";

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
  | "objectClick";

export interface WorldEvent {
  /** Celda bajo el puntero (`pickCell` dentro de la máscara), o `null`. */
  cellId: number | null;
  /** `layerObject2Num` del objeto, solo en `objectClick`. */
  gfxId?: number;
  /** Solo en `actorClick` y `actorHover` (sprint 13). */
  actorId?: number;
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
