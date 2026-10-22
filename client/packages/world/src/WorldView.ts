/**
 * Implementación de C7, parte de mapa (sprint 12, T5 y T6): aplicación Pixi, escena del mapa,
 * cámara y entrada. Contrato y semántica en `packages/world/README.md`.
 */

// El renderer de la app corre con una CSP sin `unsafe-eval`: Pixi v8 necesita sus funciones de
// sincronización estáticas en lugar de `new Function`.
import "pixi.js/unsafe-eval";

import type { WorldMapModel } from "@dc/game-core";
import { pickCell } from "@dc/game-core/rules";
import { Application, ColorMatrixFilter, Container } from "pixi.js";

import { ActorLayer } from "./actors/ActorLayer";
import { Camera } from "./camera";
import { type InputHost, type PickResult, WorldInput } from "./input";
import { HOVER_COLOR_MATRIX } from "./layers";
import { CellFlashes } from "./map/flash";
import { MapRenderer, preloadMap } from "./map/MapRenderer";
import type {
  ActorAnimEvent,
  ActorOptions,
  CellHighlight,
  WorldActorModel,
  WorldCursor,
  WorldDiff,
  WorldEvent,
  WorldEventName,
  WorldFightModel,
  WorldFx,
  WorldModel,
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
  let hoverFilter: ColorMatrixFilter | null = null;
  let renderer: MapRenderer | null = null;
  let pendingMap: WorldMapModel | null = null;
  /**
   * Dueño de las páginas de la escena actual o pedida (README §8 y §12): se suelta cuando la
   * escena siguiente ya retiene las suyas, para no descargar páginas que comparten.
   */
  let sceneOwner: object | null = null;
  let token = 0;
  let building: Promise<void> = Promise.resolve();
  let showGrid = options.showGrid;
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
  /** Suelta lo retenido por una escena: tiles y piezas de sus objetos compuestos (T10). */
  const releaseOwner = (owner: object): void => {
    tiles.release(owner);
    sprites?.release(owner);
  };
  const now = (): number => performance.now() - mountTime;
  const sessionNow = options.now ?? (() => Date.now());
  const emitAnim = (e: ActorAnimEvent): void => {
    for (const cb of animListeners) cb(e);
  };

  // Sprint 18 (T1): estado de pelea de la vista. Solo se guarda; lo pintan `Highlights`,
  // `TeamMarks`, `Creatures` y `FxSequencer` de `src/fight/` (T4, `docs/fight-ui.md`).
  const fightScene: {
    model: WorldFightModel | null;
    highlights: Map<string, CellHighlight>;
    cursor: WorldCursor;
  } = { model: null, highlights: new Map(), cursor: "default" };
  const drainedListeners = new Set<() => void>();
  /** Secuenciador de efectos: stub de T1 (cola siempre vacía) hasta T4. */
  const fx: WorldFx = {
    idle: () => true,
    onDrained(cb) {
      drainedListeners.add(cb);
      return () => {
        drainedListeners.delete(cb);
      };
    },
  };
  /** Escena nueva: sin marcas, cursor normal y la pelea del modelo sin reproducir nada (V2). */
  const resetFight = (next: WorldFightModel | null): void => {
    fightScene.model = next;
    fightScene.highlights.clear();
    fightScene.cursor = "default";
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

  const pick = (x: number, y: number): PickResult => {
    const world = camera.screenToMap(x, y);
    const r = renderer;
    if (r === null) return { world, cellId: null, object: null };
    const maxX = (r.map.width - 1) * 53;
    const maxY = (r.map.height - 1) * 27;
    // README §9: solo se elige dentro del rectángulo de la máscara (lo enmascarado no recibe clics).
    if (world.x < 0 || world.y < 0 || world.x > maxX || world.y > maxY) {
      return { world, cellId: null, object: null };
    }
    return {
      world,
      cellId: pickCell(r.map, world.x, world.y),
      object: r.objectAt(world.x, world.y),
      actorId: actorLayer?.actorAt(world.x, world.y) ?? null,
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
    emit,
    cameraChanged: applyCamera,
    setCursor(cursor) {
      if (app !== null && app.canvas.style.cursor !== cursor) {
        app.canvas.style.cursor = cursor;
      }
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
    if (renderer !== null) {
      cameraNode.removeChild(renderer.root);
      renderer.destroy();
      renderer = null;
    }
  };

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
      try {
        if (map !== null) await preloadMap(map, tiles, owner, sprites);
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
      const current = pendingMap;
      if (current === null) return;
      const t1 = performance.now();
      const built = new MapRenderer(current, tiles, {
        animate: options.animate,
        showGrid,
        ...(hooks.warn !== undefined ? { warn: hooks.warn } : {}),
        ...(sprites !== undefined ? { sprites } : {}),
      });
      const t2 = performance.now();
      renderer = built;
      pendingMap = null;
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
        });
        actorLayer = layer;
        layer.addAll(actors.values());
      }
      flashes = new CellFlashes(built.layers().select, current);
      input.sceneChanged();
      const actorsReady = layer === null ? Promise.resolve() : layer.ready();
      // Las capas de actores retiradas se sueltan cuando esta retiene lo suyo.
      releaseRetired(actorsReady);
      await actorsReady;
      if (my !== token || destroyed) return;
      layer?.tick(now());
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
    const t = performance.now() - mountTime;
    renderer?.tick(t);
    // Con `animate: false` también: las vistas dibujan su frame 0 al terminar de cargar.
    actorLayer?.tick(t);
    flashes?.tick(t);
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
        resolution: globalThis.devicePixelRatio ?? 1,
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
      hoverFilter = new ColorMatrixFilter();
      hoverFilter.matrix = [...HOVER_COLOR_MATRIX] as typeof hoverFilter.matrix;
      created.stage.eventMode = "none";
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
      on(canvas, "pointerleave", () => input.pointerLeave());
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
      actors = new Map(model.actors);
      resetFight(model.fight);
      requestScene(model.map);
    },

    apply(diff: WorldDiff) {
      if (destroyed) return;
      if (diff.kind === "map.replaced") {
        // README §15.2: quita todos los actores; detrás llegan los `actor.added` del mapa nuevo.
        actors = new Map();
        resetFight(null);
        requestScene(diff.map);
        return;
      }
      if (diff.kind === "fight.model") {
        if (diff.fight === null) resetFight(null);
        else fightScene.model = diff.fight;
        return;
      }
      if (diff.kind === "fight.fx") {
        // T4: `FxSequencer.enqueue(diff.commands)`. Sin secuenciador no hay nada que esperar.
        return;
      }
      if (diff.kind === "actor.added" || diff.kind === "actor.changed") {
        actors.set(diff.actor.id, diff.actor);
        if (diff.kind === "actor.added") actorLayer?.add(diff.actor);
        else actorLayer?.change(diff.actor);
        input.refreshHover();
        return;
      }
      if (diff.kind === "actor.moved") {
        actorLayer?.move(diff.id, diff.movement);
        return;
      }
      if (diff.kind === "actor.anim") {
        actorLayer?.setForcedAnim(diff.id, diff.anim);
        return;
      }
      if (diff.kind === "actor.removed") {
        actors.delete(diff.id);
        actorLayer?.remove(diff.id);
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

    setZoom(z) {
      camera.setZoom(z);
      applyCamera();
      input.refreshHover();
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
    },

    setCursor(kind) {
      fightScene.cursor = kind;
    },

    fx,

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
        if (t === token) return;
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
      drainedListeners.clear();
      resetFight(null);
      hoverFilter?.destroy();
      hoverFilter = null;
      cameraNode.destroy({ children: true });
      // `removeView` quita el lienzo; las texturas son de la biblioteca y no se tocan.
      app?.destroy({ removeView: true }, { children: false, texture: false });
      app = null;
    },
  };
  return view;
}
