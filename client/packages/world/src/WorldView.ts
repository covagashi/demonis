/**
 * Implementación de C7, parte de mapa (sprint 12, T5 y T6): aplicación Pixi, escena del mapa,
 * cámara y entrada. Contrato y semántica en `packages/world/README.md`.
 */

// El renderer de la app corre con una CSP sin `unsafe-eval`: Pixi v8 necesita sus funciones de
// sincronización estáticas en lugar de `new Function`.
import { type RenderInfo, readRenderInfo } from "./renderInfo";
import "pixi.js/unsafe-eval";

import {
  attachPageRenderer,
  type ModernDecor,
  type TileLibrary,
} from "@dc/assets-runtime";
import type { WorldMapModel } from "@dc/game-core";
import { cellToScreen, pickCell, spriteYOffset } from "@dc/game-core/rules";
import {
  Application,
  Assets,
  ColorMatrixFilter,
  Container,
  type Texture,
} from "pixi.js";

import { ActorLayer } from "./actors/ActorLayer";
import { labelBaseY } from "./actors/labels";
import { Backdrop } from "./backdrop";
import { Camera } from "./camera";
import { DAYLIGHT_DAY, type DaylightTint, daylightMatrix } from "./daylight";
import { Bubbles } from "./fight/Bubbles";
import { Creatures } from "./fight/Creatures";
import { FxSequencer, type FxSequencerHost } from "./fight/FxSequencer";
import { withoutFightAnimations } from "./fight/fightAnimations";
import { Highlights } from "./fight/Highlights";
import { Points } from "./fight/Points";
import { RetainedChanges, unsyncedActors } from "./fight/Retained";
import { FX_FPS, SpellFxPlayer } from "./fight/SpellFxPlayer";
import { TeamMarks } from "./fight/TeamMarks";
import {
  type InputHost,
  isTouchSample,
  type PickResult,
  WorldInput,
} from "./input";
import { HOVER_COLOR_MATRIX } from "./layers";
import { CellFlashes } from "./map/flash";
import { MapRenderer, preloadMap } from "./map/MapRenderer";
import { preloadModernDecor, withModernDecor } from "./map/modern";
import { ArchimonsterMarkers } from "./overlays/archimonster";
import { EdgeOverlay } from "./overlays/edges";
import { CellPins } from "./overlays/pins";
import { tacticCells } from "./tactic";
import type {
  ActorAnimEvent,
  ActorOptions,
  CellHighlight,
  WorldActorModel,
  WorldCellPin,
  WorldCursor,
  WorldDiff,
  WorldEdge,
  WorldEvent,
  WorldEventName,
  WorldFightModel,
  WorldFx,
  WorldMarker,
  WorldModel,
  WorldTacticState,
  WorldView,
  WorldViewOptions,
} from "./types";

/** Tiempos de la última escena (diagnóstico y rendimiento; no es parte de C7). */
export interface SceneStats {
  mapId: number;
  /** Carga de texturas que faltaban (ms). */
  loadMs: number;
  /** Construcción de la escena con las texturas cargadas (ms). */
  buildMs: number;
  animated: number;
  /** Memoria de vídeo de la biblioteca de tiles tras construir (bytes) y la parte retenida por escenas. */
  textureBytes: number;
  pinnedBytes: number;
  /** Vistas de actores dibujadas y memoria de la biblioteca de sprites (sprint 13; 0 sin `sprites`). */
  actors?: number;
  spriteBytes?: number;
  spritePinnedBytes?: number;
}

export interface WorldViewHooks {
  onSceneBuilt?(stats: SceneStats): void;
  /** Avisos del renderer (los de la biblioteca van por la suya). */
  warn?(message: string): void;
}

/** Duración mínima de una animación de pelea pasajera antes de volver al reposo. */
const CASTER_ANIM_MIN_MS = 1000;
/** Cursor CSS de cada cursor de pelea. */
const FIGHT_CURSOR_CSS: Readonly<Record<WorldCursor, string>> = {
  default: "default",
  spell: "crosshair",
  forbidden: "not-allowed",
};

function withObjectFrame(
  map: WorldMapModel,
  diff: Extract<WorldDiff, { kind: "map.objectFrame" }>,
): WorldMapModel {
  const frames = new Map(map.objectFrames);
  frames.set(diff.cell, diff.frame);
  const interactive = new Map(map.objectInteractive);
  if (diff.interactive === undefined) interactive.delete(diff.cell);
  else interactive.set(diff.cell, diff.interactive);
  return { ...map, objectFrames: frames, objectInteractive: interactive };
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export function createWorldView(
  options: WorldViewOptions,
  hooks: WorldViewHooks = {},
): WorldView {
  const tiles = options.assets;
  const listeners = new Map<WorldEventName, Set<(e: WorldEvent) => void>>();
  const camera = new Camera(1, 1);
  const cameraNode = new Container({ label: "camera" });
  cameraNode.eventMode = "none";

  let app: Application | null = null;
  /** Baja del renderizador en `pageTextures` (sprint 59). */
  let detachPages: (() => void) | null = null;
  let hoverFilter: ColorMatrixFilter | null = null;
  /** Sprint 54 (T1): copia desenfocada del mapa en las franjas del lienzo de 1280×800. */
  let backdrop: Backdrop | null = null;
  /** Sprint 30 (T8): transformación del ciclo día/noche vigente y su filtro (perezoso). */
  let daylight: DaylightTint = DAYLIGHT_DAY;
  let daylightFilter: ColorMatrixFilter | null = null;
  let renderer: MapRenderer | null = null;
  let pendingMap: WorldMapModel | null = null;
  /**
   * Sprint 34 (T2, README §20): modo táctico pedido (sobrevive a la reconstrucción de la escena),
   * la subárea con que se pintó y la carga en curso de sus baldosas.
   */
  const tactic = {
    on: false,
    colorful: false,
    subarea: null as number | null,
    token: 0,
    loading: Promise.resolve() as Promise<void>,
  };
  /**
   * Dueño de las páginas de la escena actual o pedida (README §8 y §12): se suelta cuando la
   * escena siguiente ya retiene las suyas, para no descargar páginas que comparten.
   */
  let sceneOwner: object | null = null;
  let token = 0;
  let building: Promise<void> = Promise.resolve();
  let showGrid = options.showGrid;
  let fpsCap = 0;
  let renderScale = 1;
  let decorAnimations = true;
  let spellEffects = true;
  let fightAnimations = true;
  let paused = false;
  let renders = 0;
  let info: RenderInfo | null = null;
  let mountTime = 0;
  let destroyed = false;
  const cleanups: Array<() => void> = [];
  let actorOptions: ActorOptions = {
    showAllNames: options.showAllNames ?? false,
    viewAllMonstersInGroup: options.viewAllMonstersInGroup ?? false,
  };
  /** Oyentes de `onActorAnimEvent` (los alimenta `ActorLayer`, sprint 13 T6). */
  const animListeners = new Set<(e: ActorAnimEvent) => void>();
  /** Actores del modelo vigente (con escena o sin ella): la capa se puebla desde aquí. */
  let actors = new Map<number, WorldActorModel>();
  let actorLayer: ActorLayer | null = null;
  let flashes: CellFlashes | null = null;
  /**
   * Capas de actores de escenas ya destruidas cuyos dueños siguen retenidos hasta que la escena
   * siguiente (con mapa) tenga su carga inicial (README §15.6: vistas nuevas antes de soltar las
   * viejas).
   */
  let retiredActors: Array<(after: Promise<unknown>) => void> = [];
  const sprites = options.sprites;
  /** Sprint 29 (T13): biblioteca del mapa moderno que retiene cada dueño de escena. */
  const modernOwners = new Map<object, TileLibrary>();
  /** Suelta lo retenido por una escena: tiles y piezas de sus objetos compuestos (T10). */
  const releaseOwner = (owner: object): void => {
    tiles.release(owner);
    sprites?.release(owner);
    modernOwners.get(owner)?.release(owner);
    modernOwners.delete(owner);
  };
  const now = (): number => performance.now() - mountTime;
  const sessionNow = options.now ?? (() => Date.now());
  const emitAnim = (e: ActorAnimEvent): void => {
    for (const cb of animListeners) cb(e);
  };

  // Sprint 18: escena de pelea de la vista (`docs/fight-ui.md` §3 a §5, §8). El estado se guarda
  // aquí (sobrevive a la reconstrucción de la escena) y lo pintan los renderers de `src/fight/`.
  const fightScene: {
    model: WorldFightModel | null;
    highlights: Map<string, CellHighlight>;
    cursor: WorldCursor;
  } = { model: null, highlights: new Map(), cursor: "default" };
  /** Cursor que pide la entrada del sprint 12 (paneo, actor u objeto bajo el puntero). */
  let inputCursor: "default" | "pointer" | "grab" | "grabbing" = "default";
  const creatures = new Creatures(options.creatures);
  /** Reloj de efectos: el de la vista, o congelado y avanzado a mano (`debug.stepFx`). */
  const fxClock = { frozenAt: null as number | null, stepped: 0 };
  const fxNow = (): number =>
    fxClock.frozenAt === null ? now() : fxClock.frozenAt + fxClock.stepped;
  const warn = (message: string): void => {
    if (hooks.warn !== undefined) hooks.warn(message);
    else console.warn(message);
  };
  const player = new SpellFxPlayer({
    ...(options.spellFx === undefined ? {} : { library: options.spellFx }),
    warn,
  });
  /** Renderers de pelea de la escena construida (se destruyen con ella). */
  let highlights: Highlights | null = null;
  let teamMarks: TeamMarks | null = null;
  let points: Points | null = null;
  let bubbles: Bubbles | null = null;
  /**
   * Sprint 29 (T8): superposiciones del modelo vigente (sobreviven a la reconstrucción de la
   * escena; `showSession` y `map.replaced` las sustituyen) y sus renderers de la escena.
   */
  const overlayState: {
    edges: readonly WorldEdge[];
    markers: readonly WorldMarker[];
    pins: readonly WorldCellPin[];
  } = { edges: [], markers: [], pins: [] };
  let edgeOverlay: EdgeOverlay | null = null;
  let pinOverlay: CellPins | null = null;
  let markerOverlay: ArchimonsterMarkers | null = null;
  /** Logo de archimonstruo: se pide una vez por vista, la primera vez que hace falta. */
  let markerTexture: Texture | null = null;
  let markerLoad: Promise<void> | null = null;
  const ensureMarkerTexture = (): void => {
    const url = options.archimonsterUrl;
    if (url === undefined || markerLoad !== null) return;
    markerLoad = Assets.load<Texture>(url).then(
      (texture) => {
        if (destroyed) return;
        markerTexture = texture;
        markerOverlay?.setTexture(texture);
      },
      (error: unknown) => {
        warn(
          `world: no se pudo cargar ${url}: ${error instanceof Error ? error.message : String(error)}`,
        );
      },
    );
  };
  /** Pinta las superposiciones guardadas; en pelea, ocultas (y sin clics). */
  const applyOverlays = (): void => {
    const fighting = fightScene.model !== null;
    edgeOverlay?.set(overlayState.edges);
    edgeOverlay?.setVisible(!fighting);
    if (overlayState.markers.length > 0) ensureMarkerTexture();
    markerOverlay?.set(overlayState.markers);
    markerOverlay?.setHidden(fighting);
    pinOverlay?.setHidden(fighting);
    pinOverlay?.set(overlayState.pins);
    input.refreshHover();
  };
  /**
   * Estado diferido (§5): actores cuyo cambio de celda o baja espera a su `slide`/`teleport` o
   * `casterAnim`/`remove` en la cola. Se suelta con el modelo vigente (`actors`).
   */
  const retained = new RetainedChanges({
    hasPending: (id, kinds) => sequencer.hasPending(id, kinds),
    applyMove(id) {
      const model = actors.get(id);
      if (model !== undefined) actorLayer?.change(model);
      input.refreshHover();
    },
    applyRemoval(id) {
      if (!actors.has(id)) actorLayer?.remove(id);
      input.refreshHover();
    },
  });

  const cellPos = (cell: number): { x: number; y: number } | null => {
    const map = renderer?.map;
    const data = map?.cells[cell];
    if (map === undefined || data === undefined) return null;
    const p = cellToScreen(cell, map.width, data.groundLevel);
    return { x: p.x, y: p.y + spriteYOffset(data) };
  };
  const actorPos = (id: number): { x: number; y: number } | null => {
    const root = actorLayer?.view(id)?.root;
    return root === undefined ? null : { x: root.x, y: root.y };
  };

  const sequencerHost: FxSequencerHost = {
    ready: () => renderer !== null && app !== null,
    playSpell(cmd, onEnd) {
      const r = renderer;
      // Sin efectos (sprint 38): `null` libera el turno del secuenciador en el acto.
      if (r === null || !spellEffects) return null;
      return player.play(
        cmd,
        { layer: r.layers().object2, actorPos, cellPos },
        fxNow(),
        {
          onEnd,
          onSound: (soundId) =>
            emitAnim({
              actorId: cmd.casterId,
              anim: `fx:${cmd.gfx}`,
              type: "sound",
              soundId,
            }),
        },
      );
    },
    casterAnim(actorId, anim, blockMs) {
      actorLayer?.playAnim(
        actorId,
        anim,
        Math.max(blockMs, CASTER_ANIM_MIN_MS),
      );
    },
    points(cmd) {
      points?.add(cmd, fxNow());
    },
    bubble(cmd) {
      bubbles?.bubble(cmd, fxNow());
    },
    extraClip(cmd) {
      bubbles?.extraClip(cmd, fxNow());
    },
    cellMark(cmd) {
      bubbles?.cellMark(cmd, fxNow());
    },
    slide(actorId) {
      retained.dropMove(actorId);
      const model = actors.get(actorId);
      if (model === undefined || actorLayer === null) return 0;
      const ms = actorLayer.slide(model);
      input.refreshHover();
      return ms;
    },
    teleport(actorId) {
      retained.releaseMove(actorId);
    },
    remove(actorId) {
      retained.releaseRemoval(actorId);
    },
    flushRetained: () => retained.releaseAll(),
    commandEnded: () => retained.settle(),
  };
  const sequencer = new FxSequencer(sequencerHost, fxNow);

  const applyFightModel = (): void => {
    const model = fightScene.model;
    teamMarks?.setModel(model);
    creatures.setModel(model, actorLayer);
  };

  /** Escena nueva: sin marcas, cursor normal y la pelea del modelo sin reproducir nada (V2). */
  const resetFight = (next: WorldFightModel | null): void => {
    fightScene.model = next;
    fightScene.highlights.clear();
    fightScene.cursor = "default";
    highlights?.clear();
    sequencer.reset();
    player.clear();
    points?.clear();
    bubbles?.clear();
    retained.clear();
    applyCursor();
    applyFightModel();
  };

  /** El cursor de la entrada (paneo, actor, objeto) gana al de pelea (`docs/fight-ui.md` §3). */
  function applyCursor(): void {
    const css =
      inputCursor !== "default"
        ? inputCursor
        : FIGHT_CURSOR_CSS[fightScene.cursor];
    if (app !== null && app.canvas.style.cursor !== css) {
      app.canvas.style.cursor = css;
    }
  }

  const fx: WorldFx = {
    idle: () => sequencer.idle(),
    onDrained: (cb) => sequencer.onDrained(cb),
  };

  /** Avanza efectos, cola, números, burbujas y marcas al reloj de efectos. */
  const tickFight = (): void => {
    const t = fxNow();
    player.tick(t);
    sequencer.tick();
    if (fightScene.model !== null && actorLayer !== null && sequencer.idle()) {
      // Hallazgo 11 (prueba manual del 29-oct): con la cola vacía, lo retenido se suelta y la
      // capa dibuja el modelo vigente de cada actor (`unsyncedActors`).
      retained.settle();
      const layer = actorLayer;
      for (const model of unsyncedActors(
        actors,
        (id) => layer.modelOf(id),
        retained,
      )) {
        const drawn = layer.modelOf(model.id);
        warn(
          `world: el actor ${model.id} no dibujaba su modelo vigente; resincronizado`,
        );
        layer.change(model);
        if (drawn?.movement !== model.movement)
          layer.move(model.id, model.movement);
      }
    }
    points?.tick(t);
    bubbles?.tick(t);
    teamMarks?.tick();
  };

  const emit = (name: WorldEventName, e: WorldEvent): void => {
    for (const cb of listeners.get(name) ?? []) cb(e);
  };

  const applyCamera = (): void => {
    cameraNode.position.set(camera.stageX, camera.stageY);
    cameraNode.scale.set(camera.stageScale);
    if (renderer !== null) {
      const f = camera.clientFrame;
      renderer.root.position.set(f.offsetX, f.offsetY);
      renderer.root.scale.set(f.zoom);
    }
  };

  /** Sprint 54 (T1): regenera el fondo de las franjas con la escena tal como está. */
  const refreshBackdrop = (): void => {
    if (app === null || backdrop === null || renderer === null || destroyed)
      return;
    backdrop.refresh(
      app.renderer,
      app.stage,
      camera.viewWidth,
      camera.viewHeight,
      camera.maskRect(),
    );
  };

  /** Sprint 30 (T8): pone el filtro del ciclo día/noche en la escena actual (o lo quita). */
  const applyDaylight = (): void => {
    if (renderer === null) return;
    const matrix = daylightMatrix(daylight);
    if (matrix === null) {
      renderer.setDaylightFilter(null);
      return;
    }
    daylightFilter ??= new ColorMatrixFilter();
    daylightFilter.matrix = matrix as typeof daylightFilter.matrix;
    renderer.setDaylightFilter(daylightFilter);
  };

  /**
   * Sprint 34 (T2): pinta (o quita) el modo táctico en la escena actual. Carga antes las baldosas
   * con el dueño de la escena (de la biblioteca global, también en un mapa moderno).
   */
  const applyTactic = (): void => {
    const my = ++tactic.token;
    const r = renderer;
    if (r === null) return;
    if (!tactic.on) {
      r.setTactic(null);
      input.refreshHover();
      return;
    }
    const subarea = options.subareaOf?.(r.map.mapId) ?? null;
    tactic.subarea = subarea;
    const { cells, backup } = tacticCells(r.map, subarea, tactic.colorful);
    const changed = [...backup.keys()];
    const ids = new Set<number>();
    for (const id of changed) {
      const cell = cells[id];
      if (cell === undefined) continue;
      if (cell.layerObject1Num !== 0) ids.add(cell.layerObject1Num);
      if (cell.layerObject2Num !== 0) ids.add(cell.layerObject2Num);
    }
    tactic.loading = (async () => {
      await tiles.ready().catch(() => {});
      // Ids ausentes de `tiles.json` se pintan con color plano (objeto 1) o no se pintan (objeto
      // 2): no se piden, para no llenar de avisos el registro de la biblioteca.
      const known = [...ids].filter(
        (id) => tiles.info("object", id) !== undefined,
      );
      await tiles.load("object", known, sceneOwner ?? undefined);
      if (my !== tactic.token || renderer !== r || destroyed) return;
      r.setTactic({ cells, changed, tiles });
      input.refreshHover();
    })();
  };

  const pick = (x: number, y: number): PickResult => {
    const world = camera.screenToMap(x, y);
    const r = renderer;
    if (r === null) return { world, cellId: null, object: null };
    const m = r.mask;
    // README §9: solo se elige dentro del rectángulo de la máscara (lo enmascarado no recibe clics).
    if (
      world.x < m.left ||
      world.y < m.top ||
      world.x > m.right ||
      world.y > m.bottom
    ) {
      return { world, cellId: null, object: null };
    }
    return {
      world,
      cellId: pickCell(r.map, world.x, world.y),
      object: r.objectAt(world.x, world.y),
      actorId: actorLayer?.actorAt(world.x, world.y) ?? null,
      edge: edgeOverlay?.hit(world.x, world.y) ?? null,
    };
  };

  const host: InputHost = {
    camera,
    pick,
    setHoverObject(cellId) {
      renderer?.setHover(cellId, hoverFilter);
    },
    setHoverActor(actorId) {
      actorLayer?.setHover(actorId);
    },
    setHoverEdge(dir) {
      edgeOverlay?.setHover(dir);
    },
    emit,
    cameraChanged: applyCamera,
    setCursor(cursor) {
      inputCursor = cursor;
      applyCursor();
    },
  };
  const input = new WorldInput(host);

  /** Suelta los dueños de las capas retiradas cuando `after` termine. */
  const releaseRetired = (after: Promise<unknown>): void => {
    const list = retiredActors;
    retiredActors = [];
    for (const fn of list) fn(after);
  };

  const destroyScene = (): void => {
    if (actorLayer !== null) {
      const layer = actorLayer;
      actorLayer = null;
      // Se destruyen ya los contenedores; los dueños, cuando la escena siguiente retenga lo suyo.
      let release: (after: Promise<unknown>) => void = () => {};
      const gate = new Promise<unknown>((resolve) => {
        release = (after) => {
          void after.finally(() => resolve(undefined));
        };
      });
      layer.destroy(gate);
      retiredActors.push(release);
    }
    flashes?.destroy();
    flashes = null;
    edgeOverlay?.destroy();
    edgeOverlay = null;
    markerOverlay?.destroy();
    markerOverlay = null;
    pinOverlay?.destroy();
    pinOverlay = null;
    // Pelea: lo de la escena se va con ella (el estado de `fightScene` se queda).
    sequencer.reset();
    player.clear();
    retained.clear();
    highlights?.destroy();
    highlights = null;
    teamMarks?.destroy();
    teamMarks = null;
    points?.destroy();
    points = null;
    bubbles?.destroy();
    bubbles = null;
    if (renderer !== null) {
      cameraNode.removeChild(renderer.root);
      renderer.destroy();
      renderer = null;
    }
  };

  /** Renderers de pelea de una escena recién construida, con el estado guardado. */
  function buildFight(built: MapRenderer, layer: ActorLayer | null): void {
    const layers = built.layers();
    const views = {
      view: (id: number) => layer?.view(id),
    };
    highlights = new Highlights(
      {
        zone: layers.zone,
        select: layers.select,
        pointer: layers.pointer,
        object2: layers.object2,
      },
      built.map,
    );
    highlights.set([...fightScene.highlights.values()]);
    teamMarks = new TeamMarks(layers.object2, layers.overlay, views);
    points = new Points(layers.overlay, views);
    bubbles = new Bubbles(layers.overlay, views, {
      cellPos,
      ...(options.fightClipUrl === undefined
        ? {}
        : { flagUrl: options.fightClipUrl("flag") }),
      ...(options.smileyUrl === undefined
        ? {}
        : { smileyUrl: options.smileyUrl }),
    });
    applyFightModel();
    applyCursor();
  }

  const requestScene = (map: WorldMapModel | null): void => {
    const my = ++token;
    destroyScene();
    pendingMap = map;
    // Sin mapa (entre el `GDM` corto y el completo, también al recargar el mismo mapa tras una
    // pelea) se sigue reteniendo lo de la escena anterior: lo suelta la siguiente escena con mapa
    // cuando ya retiene lo suyo, o `destroy()`.
    const previousOwner = map === null ? null : sceneOwner;
    const owner = {};
    if (map !== null) sceneOwner = owner;
    // README §11: cada reconstrucción vuelve a zoom 1 sin paneo.
    if (map !== null) camera.setMap(map.width, map.height);
    else camera.reset();
    applyCamera();
    input.sceneChanged();
    building = (async () => {
      const t0 = performance.now();
      let decor: ModernDecor | null = null;
      try {
        if (map !== null) {
          // Sprint 29 (T13): mapa moderno de Demonis con biblioteca propia (README §18).
          decor =
            (await options.modernDecor
              ?.decorFor(map)
              .catch((error: unknown) => {
                warn(
                  `world: decorado moderno del mapa ${map.mapId}: ${error instanceof Error ? error.message : String(error)}`,
                );
                return null;
              })) ?? null;
          if (decor !== null) {
            modernOwners.set(owner, decor.tiles);
            await Promise.all([
              preloadMap(map, decor.tiles, owner, sprites),
              preloadModernDecor(decor, tiles, owner),
            ]);
          } else {
            await preloadMap(map, tiles, owner, sprites);
          }
        }
      } catch (error) {
        hooks.warn?.(
          `world: fallo al cargar el mapa ${map?.mapId}: ${error instanceof Error ? error.message : String(error)}`,
        );
      } finally {
        // La escena anterior ya no existe y la nueva retiene sus páginas: se suelta la anterior.
        if (previousOwner !== null) releaseOwner(previousOwner);
      }
      if (map === null) return;
      if (my !== token || destroyed) {
        // Descartada: nadie va a usar lo que retuvo (soltarlo dos veces no hace nada).
        releaseOwner(owner);
        return;
      }
      const pending = pendingMap;
      if (pending === null) return;
      // El modelo pedido puede haber cambiado durante la carga (`GDF`): se aplica el decorado a
      // ese, que es el que se dibuja (también para actores, picking y superposiciones).
      const current =
        decor === null ? pending : withModernDecor(pending, decor);
      const t1 = performance.now();
      const built = new MapRenderer(current, decor?.tiles ?? tiles, {
        animate: options.animate,
        showGrid,
        ...(hooks.warn !== undefined ? { warn: hooks.warn } : {}),
        ...(sprites !== undefined ? { sprites } : {}),
        ...(decor !== null
          ? {
              modern: {
                foregroundObject: decor.foregroundObject,
                suns: decor.suns,
                sunTiles: tiles,
              },
            }
          : {}),
      });
      const t2 = performance.now();
      renderer = built;
      applyDaylight();
      // Sprint 34: tras reconstruir la escena el modo táctico sigue solo en pelea (el Flash lo
      // pierde con cada mapa nuevo y lo reactiva al entrar en pelea, `aks/Game.as:165-168`). Un
      // `map.replaced` al acabar la pelea no trae `fight.model` a `null`: se comprueba aquí,
      // cuando ya llegó el `fight.model` que sigue al `map.replaced` si la pelea continúa.
      if (tactic.on && fightScene.model === null) tactic.on = false;
      if (tactic.on) applyTactic();
      pendingMap = null;
      // Sprint 29 (T13): encuadre del rectángulo de la máscara moderna (`DemonisModernRecette`).
      if (decor !== null) camera.setMaskBounds(built.mask);
      cameraNode.addChild(built.root);
      applyCamera();
      if (options.animate) built.tick(performance.now() - mountTime);
      let layer: ActorLayer | null = null;
      if (sprites !== undefined) {
        const layers = built.layers();
        layer = new ActorLayer({
          map: current,
          object2: layers.object2,
          overlay: layers.overlay,
          sprites,
          animate: options.animate,
          options: actorOptions,
          now,
          sessionNow,
          warn: hooks.warn ?? ((m) => console.warn(m)),
          onAnimEvent: emitAnim,
          creatureOf: (id) => creatures.creatureOf(id),
        });
        actorLayer = layer;
        layer.addAll(actors.values());
      }
      flashes = new CellFlashes(built.layers().select, current);
      buildFight(built, layer);
      // Sprint 29 (T8): barras de borde y logos, al fondo de `overlay` (debajo de nombres y números).
      // En un mapa moderno los soles del mapa son los de `suns` (T13), no las celdas trigger.
      edgeOverlay = new EdgeOverlay(
        built.layers().overlay,
        current,
        options.edgeColor,
        decor === null ? undefined : new Set(decor.suns),
      );
      // Sprint 47 (H19, H25): espadas de las peleas y objetos del suelo, bajo los logos.
      pinOverlay = new CellPins(
        built.layers().overlay,
        current,
        options.itemIconUrl,
        options.fightClipUrl,
        options.subscribeItemIcons,
      );
      markerOverlay = new ArchimonsterMarkers(
        built.layers().overlay,
        { headOf: (id) => layer?.headOf(id) ?? null },
        markerTexture,
      );
      applyOverlays();
      input.sceneChanged();
      const actorsReady = layer === null ? Promise.resolve() : layer.ready();
      // Las capas de actores retiradas se sueltan cuando esta retiene lo suyo.
      releaseRetired(actorsReady);
      await actorsReady;
      if (my !== token || destroyed) return;
      layer?.tick(now());
      refreshBackdrop();
      const memory = tiles.memory();
      const spriteMemory = sprites?.memory();
      hooks.onSceneBuilt?.({
        mapId: current.mapId,
        loadMs: t1 - t0,
        buildMs: t2 - t1,
        animated: built.animatedCount,
        textureBytes: memory.bytes,
        pinnedBytes: memory.pinnedBytes,
        actors: layer?.viewCount ?? 0,
        spriteBytes: spriteMemory?.bytes ?? 0,
        spritePinnedBytes: spriteMemory?.pinnedBytes ?? 0,
      });
    })();
  };

  const tick = (): void => {
    renders++;
    const t = performance.now() - mountTime;
    if (decorAnimations) renderer?.tick(t);
    // Con `animate: false` también: las vistas dibujan su frame 0 al terminar de cargar.
    actorLayer?.tick(t);
    // Después de los actores: el logo sigue la posición de este fotograma.
    markerOverlay?.tick();
    flashes?.tick(t);
    tickFight();
  };

  const view: WorldView = {
    async mount(canvasParent) {
      if (app !== null || destroyed) return;
      const created = new Application();
      const width = Math.max(1, canvasParent.clientWidth);
      const height = Math.max(1, canvasParent.clientHeight);
      await created.init({
        width,
        height,
        resolution: (globalThis.devicePixelRatio ?? 1) * renderScale,
        autoDensity: true,
        background: 0x000000,
        antialias: false,
        preference: "webgl",
      });
      if (destroyed) {
        created.destroy({ removeView: true });
        return;
      }
      app = created;
      // Sprints 58 y 59: el lienzo 2D no lee páginas de bytes; con WebGL se suben al llegar.
      detachPages = attachPageRenderer(created.renderer);
      created.ticker.maxFPS = fpsCap;
      info = readRenderInfo(
        (created.renderer as { gl?: Parameters<typeof readRenderInfo>[0] }).gl,
      );
      if (paused) created.ticker.stop();
      hoverFilter = new ColorMatrixFilter();
      hoverFilter.matrix = [...HOVER_COLOR_MATRIX] as typeof hoverFilter.matrix;
      created.stage.eventMode = "none";
      backdrop = new Backdrop();
      created.stage.addChild(backdrop.sprite);
      created.stage.addChild(cameraNode);
      const canvas = created.canvas;
      canvas.style.display = "block";
      canvas.style.touchAction = "none";
      canvasParent.appendChild(canvas);
      camera.resize(width, height);
      applyCamera();

      const resize = (): void => {
        const w = Math.max(1, canvasParent.clientWidth);
        const h = Math.max(1, canvasParent.clientHeight);
        if (w === camera.viewWidth && h === camera.viewHeight) return;
        created.renderer.resize(w, h);
        camera.resize(w, h);
        applyCamera();
        refreshBackdrop();
        input.refreshHover();
      };
      const observer = new ResizeObserver(resize);
      observer.observe(canvasParent);
      cleanups.push(() => observer.disconnect());

      const local = (e: PointerEvent | WheelEvent | MouseEvent) => {
        const r = canvas.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
      };
      const sample = (e: PointerEvent) => ({
        ...local(e),
        button: e.button,
        shift: e.shiftKey,
        ctrl: e.ctrlKey,
        time: e.timeStamp,
        pointerId: e.pointerId,
        pointerType: e.pointerType,
      });
      const on = <K extends keyof HTMLElementEventMap>(
        target: HTMLElement | Window,
        type: K,
        fn: (e: HTMLElementEventMap[K]) => void,
        opts?: AddEventListenerOptions,
      ): void => {
        target.addEventListener(type, fn as EventListener, opts);
        cleanups.push(() =>
          target.removeEventListener(type, fn as EventListener, opts),
        );
      };
      on(canvas, "pointerdown", (e) => {
        if (e.button === 1) e.preventDefault(); // sin autoscroll del botón central
        canvas.setPointerCapture(e.pointerId);
        input.pointerDown(sample(e));
      });
      on(canvas, "pointermove", (e) => input.pointerMove(sample(e)));
      on(canvas, "pointerup", (e) => {
        input.pointerUp(sample(e));
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      });
      on(canvas, "pointercancel", () => input.cancel());
      on(canvas, "pointerleave", (e) => input.pointerLeave(isTouchSample(e)));
      on(canvas, "contextmenu", (e) => e.preventDefault());
      on(
        canvas,
        "wheel",
        (e) => {
          e.preventDefault();
          const p = local(e);
          input.wheel(p.x, p.y, e.deltaY, e.deltaMode);
        },
        { passive: false },
      );
      on(window, "keydown", (e) => input.keyDown(e.code, isEditable(e.target)));
      on(window, "keyup", (e) => input.keyUp(e.code));
      on(window, "blur", () => input.cancel());

      mountTime = performance.now();
      created.ticker.add(tick);
      cleanups.push(() => created.ticker.remove(tick));
    },

    showSession(model: WorldModel) {
      if (destroyed) return;
      // Sprint 34: el modo táctico solo sigue si la sesión mostrada está en pelea.
      if (model.fight === null) tactic.on = false;
      actors = new Map(model.actors);
      overlayState.edges = model.edges ?? [];
      overlayState.markers = model.markers ?? [];
      // La escena vieja se destruye primero: la pelea nueva no toca su capa de actores.
      requestScene(model.map);
      resetFight(model.fight);
    },

    apply(diff: WorldDiff) {
      if (destroyed) return;
      if (diff.kind === "map.replaced") {
        // README §15.2: quita todos los actores; detrás llegan los `actor.added` del mapa nuevo.
        actors = new Map();
        // Sprint 29: el mapa nuevo empieza sin barras ni logos (llegan con su `YEM` y su `YAM`).
        overlayState.edges = [];
        overlayState.markers = [];
        overlayState.pins = [];
        requestScene(diff.map);
        resetFight(null);
        return;
      }
      if (diff.kind === "overlay.edges") {
        overlayState.edges = diff.edges;
        applyOverlays();
        return;
      }
      if (diff.kind === "overlay.markers") {
        overlayState.markers = diff.markers;
        applyOverlays();
        return;
      }
      if (diff.kind === "overlay.pins") {
        overlayState.pins = diff.pins;
        applyOverlays();
        return;
      }
      if (diff.kind === "fight.model") {
        if (diff.fight === null) {
          // Fin de la pelea: lo que quede en cola no se reproduce, pero el estado final sí.
          sequencer.flush();
          resetFight(null);
          applyOverlays();
          // Sprint 34: el mapa vuelve a su aspecto normal (el Flash lo reconstruye al acabar).
          if (tactic.on) {
            tactic.on = false;
            applyTactic();
          }
        } else {
          // Sprint 29: al entrar en pelea se borran barras y logos (el modelo ya los vacía).
          const entering = fightScene.model === null;
          fightScene.model = diff.fight;
          applyFightModel();
          if (entering) {
            overlayState.edges = [];
            overlayState.markers = [];
            overlayState.pins = [];
            applyOverlays();
          }
        }
        return;
      }
      if (diff.kind === "fight.fx") {
        sequencer.enqueue(
          fightAnimations
            ? diff.commands
            : withoutFightAnimations(diff.commands),
        );
        return;
      }
      const fighting = fightScene.model !== null && actorLayer !== null;
      if (diff.kind === "actor.added" || diff.kind === "actor.changed") {
        actors.set(diff.actor.id, diff.actor);
        if (diff.kind === "actor.added") {
          retained.dropRemoval(diff.actor.id);
          actorLayer?.add(diff.actor);
        } else if (
          fighting &&
          (retained.hasMove(diff.actor.id) ||
            actorLayer?.modelOf(diff.actor.id)?.cell !== diff.actor.cell)
        ) {
          // §5: el cambio de celda espera a su `slide`/`teleport` si lo hay en la cola.
          retained.holdMove(diff.actor.id);
        } else {
          actorLayer?.change(diff.actor);
        }
        input.refreshHover();
        return;
      }
      if (diff.kind === "actor.moved") {
        // Un camino normal (`GA;1`) no espera: su cambio de celda va ya.
        retained.releaseMove(diff.id);
        actorLayer?.move(diff.id, diff.movement);
        return;
      }
      if (diff.kind === "actor.anim") {
        actorLayer?.setForcedAnim(diff.id, diff.anim);
        return;
      }
      if (diff.kind === "actor.removed") {
        actors.delete(diff.id);
        retained.dropMove(diff.id);
        if (fighting) {
          // §5: la baja espera a su `casterAnim`/`remove` si los hay en la cola.
          retained.holdRemoval(diff.id);
        } else {
          actorLayer?.remove(diff.id);
        }
        input.refreshHover();
        return;
      }
      if (renderer !== null) {
        renderer.setObjectFrame(diff.cell, diff.frame, diff.interactive);
        input.refreshHover();
      } else if (pendingMap !== null) {
        pendingMap = withObjectFrame(pendingMap, diff);
      }
    },

    on(event, cb) {
      let set = listeners.get(event);
      if (set === undefined) {
        set = new Set();
        listeners.set(event, set);
      }
      set.add(cb);
      return () => {
        set.delete(cb);
      };
    },

    setGridVisible(on) {
      showGrid = on;
      renderer?.setGridVisible(on);
    },

    setDaylight(tint) {
      daylight = { ...tint };
      applyDaylight();
      refreshBackdrop();
    },

    setTacticMode(on, colorful) {
      if (destroyed) return;
      if (on === tactic.on && (!on || colorful === tactic.colorful)) return;
      tactic.on = on;
      tactic.colorful = colorful;
      applyTactic();
    },

    setFpsCap(cap) {
      fpsCap = Number.isFinite(cap) && cap > 0 ? cap : 0;
      if (app !== null) app.ticker.maxFPS = fpsCap;
    },

    setRenderScale(scale) {
      const next = Number.isFinite(scale) && scale > 0 ? Math.min(scale, 1) : 1;
      if (next === renderScale) return;
      renderScale = next;
      if (app === null) return;
      app.renderer.resize(
        camera.viewWidth,
        camera.viewHeight,
        (globalThis.devicePixelRatio ?? 1) * renderScale,
      );
    },

    setDecorAnimations(on) {
      decorAnimations = on;
    },

    setSpellEffects(on) {
      spellEffects = on;
    },

    setFightAnimations(on) {
      fightAnimations = on;
    },

    showOverheads(items) {
      const t = fxNow();
      for (const item of items) {
        if (item.kind === "smiley") bubbles?.smiley(item, t);
        else bubbles?.speech(item, t);
      }
    },

    setPaused(next) {
      if (next === paused) return;
      paused = next;
      if (app === null) return;
      if (paused) app.ticker.stop();
      else app.ticker.start();
    },

    renderInfo: () => info,

    setZoom(z) {
      camera.setZoom(z);
      applyCamera();
      input.refreshHover();
    },

    centerOnActor(id) {
      const p = actorPos(id);
      if (p === null) return false;
      camera.centerOn(p.x, p.y);
      applyCamera();
      input.refreshHover();
      return true;
    },

    actorToScreen(id) {
      const p = actorPos(id);
      return p === null ? null : camera.mapToScreen(p.x, p.y);
    },

    actorHeadToScreen(id) {
      const view = actorLayer?.view(id);
      if (view === undefined) return null;
      return camera.mapToScreen(
        view.root.x,
        labelBaseY(view.root.y, view.labelTop(), view.look.scaleY),
      );
    },

    flashCells(cells, _kind) {
      flashes?.add(cells, now());
    },

    setActorOptions(next) {
      actorOptions = { ...actorOptions, ...next };
      actorLayer?.setOptions(actorOptions);
      input.refreshHover();
    },

    setHighlights(list) {
      for (const h of list) {
        if (h.cells.length === 0) fightScene.highlights.delete(h.key);
        else fightScene.highlights.set(h.key, h);
      }
      highlights?.set(list);
    },

    setCursor(kind) {
      fightScene.cursor = kind;
      applyCursor();
    },

    fx,

    debug: {
      renders: () => renders,
      highlights: () => highlights?.drawn() ?? [],
      cursor: () => fightScene.cursor,
      fxLog: () => sequencer.log(),
      enqueueFx(commands) {
        sequencer.enqueue(commands);
      },
      freezeFx(on) {
        if (on && fxClock.frozenAt === null) {
          fxClock.frozenAt = now();
          fxClock.stepped = 0;
        } else if (!on) {
          fxClock.frozenAt = null;
          fxClock.stepped = 0;
        }
      },
      stepFx(frames) {
        if (fxClock.frozenAt === null) return;
        fxClock.stepped += (Math.max(0, frames) * 1000) / FX_FPS;
        tickFight();
      },
      fxFrames: () => player.frames(),
      cellToCanvas(cell) {
        const p = cellPos(cell);
        return p === null ? null : camera.mapToScreen(p.x, p.y);
      },
      actorToCanvas(id) {
        const p = actorPos(id);
        return p === null ? null : camera.mapToScreen(p.x, p.y);
      },
      creatureOf: (id) => actorLayer?.creatureOf(id) ?? null,
      overlays: () => ({
        edges: edgeOverlay?.drawn() ?? [],
        markers: markerOverlay?.drawn() ?? [],
        pins: [...(pinOverlay?.drawn() ?? [])],
      }),
      daylight: () => (renderer === null ? null : { ...daylight }),
      tactic: (): WorldTacticState => ({
        on: tactic.on,
        colorful: tactic.colorful,
        subarea: tactic.on ? tactic.subarea : null,
        drawn: renderer?.tacticDrawn() ?? null,
      }),
      camera() {
        const f = camera.clientFrame;
        return {
          scale: camera.stageScale / camera.zoom,
          originX: camera.stageX - camera.panX,
          originY: camera.stageY - camera.panY,
          zoom: camera.zoom,
          panX: camera.panX,
          panY: camera.panY,
          frame: { offsetX: f.offsetX, offsetY: f.offsetY, zoom: f.zoom },
        };
      },
    },

    onActorAnimEvent(cb) {
      animListeners.add(cb);
      return () => {
        animListeners.delete(cb);
      };
    },

    async sceneReady() {
      for (;;) {
        const t = token;
        await building;
        if (t !== token) continue;
        // Actores añadidos tras construir la escena: su carga inicial también cuenta.
        await actorLayer?.ready();
        // Sprint 34: y las baldosas del modo táctico si está pedido.
        const tt = tactic.token;
        await tactic.loading;
        if (t === token && tt === tactic.token) return;
      }
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      token++;
      for (const fn of cleanups.splice(0)) fn();
      destroyScene();
      releaseRetired(Promise.resolve());
      actors = new Map();
      pendingMap = null;
      if (sceneOwner !== null) releaseOwner(sceneOwner);
      sceneOwner = null;
      listeners.clear();
      animListeners.clear();
      resetFight(null);
      overlayState.edges = [];
      overlayState.markers = [];
      // El logo (73x96 px) se queda en la caché de `Assets`: la vista siguiente lo reutiliza.
      markerTexture = null;
      hoverFilter?.destroy();
      hoverFilter = null;
      daylightFilter?.destroy();
      daylightFilter = null;
      backdrop?.destroy();
      backdrop = null;
      cameraNode.destroy({ children: true });
      // `removeView` quita el lienzo; las texturas son de la biblioteca y no se tocan.
      detachPages?.();
      detachPages = null;
      app?.destroy({ removeView: true }, { children: false, texture: false });
      app = null;
    },
  };
  return view;
}
