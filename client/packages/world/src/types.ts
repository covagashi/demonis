/**
 * Contrato del mundo (C7 con las ampliaciones del sprint 12). El modelo (`WorldModel`,
 * `WorldMapModel`, `WorldDiff`) vive en `@dc/game-core` porque lo producen sus selectores; aquí se
 * reexporta y se añade lo propio de la vista. Semántica: `packages/world/README.md`.
 */

import type {
  ModernDecorSource,
  SpellFxLibrary,
  SpriteLibrary,
  TileLibrary,
} from "@dc/assets-runtime";
import type { Container } from "pixi.js";
import type { DaylightTint } from "./daylight/table";
import type { RenderInfo } from "./renderInfo";

export type {
  ActorLabel,
  ActorLook,
  CreatureResolver,
  CreatureSource,
  CreatureSprite,
  FollowerLook,
  FxCommand,
  MountLook,
  OverheadView,
  ResolvedAccessory,
  WorldActorAnim,
  WorldActorModel,
  WorldCellPin,
  WorldDiff,
  WorldEdge,
  WorldEdgeDir,
  WorldFightModel,
  WorldFxBatch,
  WorldMapModel,
  WorldMarker,
  WorldModel,
} from "@dc/game-core";

import type {
  CreatureResolver,
  FxCommand,
  OverheadView,
  WorldDiff,
  WorldEdgeDir,
  WorldModel,
} from "@dc/game-core";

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
  /**
   * Sprint 29 (T8): color `0xRRGGBB` de las barras de borde. La app pasa `--c-accent-soft` (el
   * renderer no lee CSS); por defecto, su valor de `tokens.css`.
   */
  edgeColor?: number;
  /**
   * Sprint 29 (T8): URL de `demonis/archimonstre.webp` (logo de archimonstruo). Sin ella no se
   * dibuja el logo (tests y arnés del mapa); la app siempre la pasa.
   */
  archimonsterUrl?: string;
  /**
   * Sprint 47 (H25): icono de un objeto del suelo por plantilla (`null` si aún no hay atlas). Sin
   * ella los objetos se dibujan como un saquito.
   */
  itemIconUrl?: (templateId: number) => string | null;
  /** Sprint 53 (H25): avisa de que llegó un atlas de iconos (`itemIconUrl` ya puede dar la URL). */
  subscribeItemIcons?: (listener: () => void) => () => void;
  /**
   * Sprint 50 (T5): SVG de las espadas de una pelea por clip (`icons/fights/<clip>.svg`, sacado de
   * `clips/sprites/<clip>.swf`) y, con `"flag"`, la bandera de `Gf` (`clips/flag.swf`). Sin ella se
   * dibujan con `Graphics`.
   */
  fightClipUrl?: (clip: number | "flag") => string;
  /** Sprint 51 (H34): SVG de una carita (`icons/smileys/<n>.svg`); sin ella no se pintan. */
  smileyUrl?: (smiley: number) => string;
  /**
   * Sprint 29 (T13, README §18): decorado propio de los mapas modernos de Demonis
   * (`createModernDecorSource`). Si admite el mapa, sus suelos y objetos salen de la biblioteca
   * del mapa y se añaden el primer plano y los soles; si no (o sin la opción), todo va con
   * `assets`, como hasta ahora.
   */
  modernDecor?: ModernDecorSource;
  /**
   * Sprint 34 (T2, README §20): subárea de un mapa (lang `maps`, `MA.m[mapId].sa`; `mapSubarea`
   * de `@dc/game-core`) para las baldosas del modo táctico con «ColorfulTactic». Sin ella, o si
   * devuelve `null`, se usan las baldosas sin color.
   */
  subareaOf?: (mapId: number) => number | null;
}

/** Opciones de actores que se pueden cambiar en caliente (`setActorOptions`). */
export interface ActorOptions {
  showAllNames: boolean;
  /**
   * Sprint 54 (T5): con `false` el nombre al pasar el ratón no se pinta en el mundo (lo enseña el
   * aviso contextual de la UI); `showAllNames` sigue mandando. Ausente = `true`.
   */
  hoverLabel?: boolean;
  viewAllMonstersInGroup: boolean;
  /**
   * Sprint 51 (H46, `display.transparentPlayers`): vista fantasma, los actores al 60 %
   * (`setSpriteGhostView`, `GHOSTVIEW_SPRITE_ALPHA = 60`, `ank/battlefield/Constants.as:28`).
   */
  ghostView?: boolean;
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
  /**
   * Sprint 54 (T5): el puntero entra en un objeto interactivo (`cellId` y `gfxId` del objeto) o
   * sale de él (`cellId: null`). El actor gana al objeto, como en el hover y en el clic.
   */
  | "objectHover"
  /** Sprint 18: arrastre con el izquierdo soltado en otra celda (`from` = origen). */
  | "dragDrop"
  /**
   * Sprint 29 (T8): clic en una barra de borde o en su sol (`dir`). Gana a actores, objetos y
   * celdas: ese clic no emite `cellClick`.
   */
  | "edgeClick"
  /**
   * Sprint 55 (T2): pulsación de un dedo, para el aro de la maqueta v17 (`hold`): `start` al
   * apoyarlo, `fire` al cumplirse la pulsación larga (justo antes del clic derecho) y `end` al
   * soltarlo, moverlo o cancelarlo. `screen` es el punto pulsado.
   */
  | "touchHold";

export interface WorldEvent {
  /** Celda bajo el puntero (`pickCell` dentro de la máscara), o `null`. */
  cellId: number | null;
  /** `layerObject2Num` del objeto, solo en `objectClick`. */
  gfxId?: number;
  /** Solo en `actorClick` y `actorHover` (sprint 13), y en `dragDrop` si se suelta sobre un actor. */
  actorId?: number;
  /** Solo en `dragDrop` (sprint 18): celda y actor donde empezó el arrastre. */
  from?: { cellId: number | null; actorId?: number };
  /** Solo en `edgeClick` (sprint 29): borde de la salida. */
  dir?: WorldEdgeDir;
  /**
   * Sprint 55 (T2): el clic, el arrastre o la pulsación vienen de un dedo (`pointerType` `touch` o
   * `pen`). Ausente con el ratón.
   */
  touch?: true;
  /** Solo en `touchHold` (sprint 55). */
  hold?: "start" | "fire" | "end";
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
  /**
   * Sprint 30 (T8, ampliación de C7): transformación de color del ciclo día/noche
   * (`docs/daynight.md`) sobre el contenedor `masked` (suelo, capas 1 y 2, actores, rejilla y
   * marcas); nunca sobre `overlay` (nombres, burbujas, números) ni la interfaz. Se conserva al
   * reconstruir la escena. `DAYLIGHT_DAY` (nivel 1) quita el filtro. La decisión de exterior y
   * ajuste la toma quien llama (`daylightFor`).
   */
  setDaylight(tint: DaylightTint): void;
  /**
   * Sprint 34 (T2, ampliación de C7, README §20): modo táctico del Flash
   * (`Battlefield.activateTacticMode`). `on` lo activa sobre la escena actual sin recargar el
   * mapa (y sobre las que se construyan después) y `colorful` elige las baldosas de la subárea
   * («ColorfulTactic», `subareaOf`) o las neutras. Quien llama lo pide solo en pelea; la vista lo
   * apaga sola al acabar la pelea (`fight.model` a `null`), en un `showSession` sin pelea y
   * al reconstruir la escena (mapa nuevo) si ya no hay pelea.
   * Repetir la llamada con otro `colorful` repinta las baldosas.
   */
  setTacticMode(on: boolean, colorful: boolean): void;
  /**
   * Sprint 30 (T6a, `display.fpsCap`): tope de fotogramas por segundo del ticker de Pixi (`maxFPS`).
   * `0` = sin límite. Se conserva si se llama antes de `mount`.
   */
  setFpsCap(cap: number): void;
  /**
   * Sprint 38 (T2, `display.renderScale`): resolución interna del lienzo respecto a la de la
   * pantalla (`devicePixelRatio * scale`), en `(0, 1]`. El lienzo ocupa lo mismo en pantalla. Se
   * conserva si se llama antes de `mount`.
   */
  setRenderScale(scale: number): void;
  /**
   * Sprint 38 (T2, `display.decorAnimations`): con `false` el decorado deja de avanzar (cada
   * objeto se queda en el frame que tenía; los de un mapa nuevo, en el primero). Los actores y
   * la pelea siguen.
   */
  setDecorAnimations(on: boolean): void;
  /**
   * Sprint 38 (T2, `combat.spellEffects`): con `false` los hechizos no se dibujan; la pelea sigue
   * igual (animación del lanzador, números y estados), solo sin el efecto.
   */
  setSpellEffects(on: boolean): void;
  /**
   * Sprint 51 (H46, `combat.fightAnimations`): con `false` la cola de pelea deja fuera los efectos
   * de hechizo, el golpe crítico y las animaciones de golpe y muerte (`fight/fightAnimations.ts`).
   */
  setFightAnimations(on: boolean): void;
  /**
   * Sprint 51 (H34, H57): bocadillos del chat del mapa y caritas sobre la cabeza
   * (`selectOverheads` de `@dc/game-core`); no bloquean y no esperan a la cola de pelea.
   */
  showOverheads(items: readonly OverheadView[]): void;
  /**
   * Sprint 38 (T4): para (`true`) o reanuda el ticker de Pixi, para una pestaña en segundo plano.
   * No toca la sesión ni el protocolo; al volver, las animaciones se ponen al día.
   */
  setPaused(paused: boolean): void;
  /** Sprint 38 (T3): rasterizador de WebGL y si es por software; `null` antes de `mount`. */
  renderInfo(): RenderInfo | null;
  /** Zoom de usuario en `[1, 3]` sobre el ajuste; se recorta al intervalo. */
  setZoom(z: number): void;
  /**
   * Sprint 50 (H42): centra la cámara en el actor sin cambiar el zoom (el límite del paneo manda).
   * `false` si el actor no está en la escena.
   */
  centerOnActor(id: number): boolean;
  /** Sprint 50 (H42): posición del actor en px CSS del lienzo; `null` si no está en la escena. */
  actorToScreen(id: number): { x: number; y: number } | null;
  /**
   * Sprint 54 (T5): lo mismo sobre la cabeza del actor (donde se pintan los bocadillos y el nombre),
   * para colocar avisos de la UI; `null` si no está en la escena.
   */
  actorHeadToScreen(id: number): { x: number; y: number } | null;
  /**
   * Destella celdas en la capa `select` (sprint 14): rombo blanco al 50 % con borde blanco de 2 px
   * que se desvanece en 1500 ms. `"trigger"` = celdas de salida (tecla `A`).
   */
  flashCells(cells: number[], kind: "trigger"): void;
  /** Cambia `showAllNames`, `viewAllMonstersInGroup` o `ghostView` sin reconstruir el mapa. */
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
  /**
   * Sprint 18 (T4): ganchos de diagnóstico y de pruebas. Opcional en el contrato (los dobles de
   * los tests no lo tienen); `createWorldView` siempre lo da. La app solo lo expone en
   * `window.__dcTest` en modo de pruebas.
   */
  readonly debug?: WorldViewDebug;
  destroy(): void;
}

/** Marca de celdas tal como está pintada (`WorldViewDebug.highlights`). */
export interface DrawnCellHighlight {
  key: string;
  layer: HighlightLayer;
  color: number;
  alpha: number;
  /** Celdas pintadas en su capa. */
  cells: readonly number[];
  /** Celdas pintadas en `object2` (objeto de capa 2 y `movement > 1`). */
  object2Cells: readonly number[];
}

/** Entrada del registro del secuenciador de efectos. */
export interface WorldFxLogEntry {
  /** ms del reloj de efectos. */
  t: number;
  kind: string;
  event: "start" | "end";
  actorId?: number;
  gfx?: string;
  /** Camino del efecto: `program`, `baked`, `generic` o `none`. */
  path?: string;
}

/** Ganchos de diagnóstico de la vista (sprint 18, T4; `window.__dcTest` de la app, T5 y T7). */
export interface WorldViewDebug {
  /** Sprint 38 (T1): fotogramas que ha dibujado el ticker desde `mount` (sin los que salta `maxFPS`). */
  renders(): number;
  /** Marcas vigentes tal como están pintadas (vacío sin escena). */
  highlights(): DrawnCellHighlight[];
  /** Cursor de pelea vigente. */
  cursor(): WorldCursor;
  /** Registro del secuenciador (los últimos 200). */
  fxLog(): readonly WorldFxLogEntry[];
  /** Encola comandos como si llegaran en un `fight.fx` (capturas sin la UI de T5). */
  enqueueFx(commands: readonly FxCommand[]): void;
  /**
   * Congela el reloj de efectos, números y burbujas (`true`) o lo suelta (`false`). Congelado,
   * solo avanza con `stepFx`.
   */
  freezeFx(on: boolean): void;
  /** Con el reloj congelado, lo avanza `frames` fotogramas de 60 fps y pinta. */
  stepFx(frames: number): void;
  /** Pasos dados por cada efecto de hechizo en escena (1 = su fotograma 0 ya pintado). */
  fxFrames(): number[];
  /** Px CSS del lienzo del centro de una celda (con su altura); `null` sin escena. */
  cellToCanvas(cell: number): { x: number; y: number } | null;
  /** Px CSS del lienzo de la posición de dibujo de un actor; `null` si no tiene vista. */
  actorToCanvas(id: number): { x: number; y: number } | null;
  /** Criatura que dibuja cada actor en modo Criaturas (`gfx`), o `null`. */
  creatureOf(id: number): { kind: string; gfx: number } | null;
  /** Cámara vigente: ajuste al lienzo, zoom de usuario, paneo y encuadre del mapa. */
  camera(): WorldCameraState;
  /**
   * Sprint 29 (T8): barras de borde y logos de archimonstruo tal como están pintados (vacío sin
   * escena; las barras, vacías en pelea).
   */
  overlays(): WorldOverlaysState;
  /**
   * Sprint 30 (T8): transformación del ciclo día/noche aplicada a la escena actual; `null` sin
   * escena construida.
   */
  daylight(): DaylightTint | null;
  /**
   * Sprint 34 (T2): modo táctico pedido y lo pintado en la escena actual (`drawn` es `null` si
   * no está aplicado o las baldosas aún cargan).
   */
  tactic(): WorldTacticState;
}

/** Modo táctico de la vista (`WorldViewDebug.tactic`). */
export interface WorldTacticState {
  on: boolean;
  colorful: boolean;
  /** Subárea con que se eligieron las baldosas (`null` = desconocida o sin `subareaOf`). */
  subarea: number | null;
  drawn: {
    /** Celdas sustituidas por baldosas. */
    cells: number;
    /** Baldosas de objeto 1 pintadas con color plano (id ausente de `tiles.json`). */
    fallback: number;
    /** Ids de baldosa pintados (objetos 1 y 2), sin repetir y en orden creciente. */
    ids: number[];
  } | null;
}

/** Superposiciones pintadas (`WorldViewDebug.overlays`). Coordenadas del espacio del mapa. */
export interface WorldOverlaysState {
  edges: Array<{
    dir: WorldEdgeDir;
    rect: { x: number; y: number; width: number; height: number };
    alpha: number;
    /** Sol dibujado por la vista (como mucho uno por borde). */
    suns: readonly number[];
    /** Celdas trigger de la salida: su sol ya lo pinta el mapa. */
    nativeSuns: readonly number[];
  }>;
  markers: Array<{
    actorId: number;
    kind: "archimonster";
    x: number | null;
    y: number | null;
    visible: boolean;
  }>;
  /** Sprint 50: espadas y objetos del suelo pintados (`CellPins.drawn`). */
  pins: Array<{ kind: "swords" | "item"; cell: number; x: number; y: number }>;
}

/** Estado de la cámara de la vista (`WorldViewDebug.camera`), en px CSS del lienzo. */
export interface WorldCameraState {
  /** Escala del escenario de 742x432 px de Flash a px CSS, sin el zoom de usuario. */
  scale: number;
  /** Origen del escenario ajustado en el lienzo. */
  originX: number;
  originY: number;
  /** Zoom de usuario en `[1, 3]`. */
  zoom: number;
  panX: number;
  panY: number;
  /** Encuadre del mapa dentro del escenario (`clientFrame`). */
  frame: { offsetX: number; offsetY: number; zoom: number };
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
