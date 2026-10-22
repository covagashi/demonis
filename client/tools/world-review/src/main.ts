/**
 * Página del arnés de revisión del mundo (sprint 12, T5): dibuja un mapa real con `@dc/world`, la
 * biblioteca de tiles por defecto (`Assets` y `Spritesheet` de Pixi, WebGL de verdad) y deja el
 * resultado en `window.__review` para `capture.ts`.
 *
 * Parámetros: `map=<id>` (fixture de `fixtures/maps/`, con clave) o `file=<id>_<fecha>.json`
 * (mapa sin clave de `assets-out/maps/`); `grid=1`, `animate=1`, `zoom=<z>`,
 * `gdf=<celda>;<frame>[;<0|1>],...`, `fps=<ms>` (mide fotogramas por segundo durante ese tiempo),
 * `anim=<n>` (sustituye los objetos de capa 2 de `n` celdas por objetos animados reales, para la
 * prueba de rendimiento: ningún mapa sin clave tiene objetos `anim_loop`).
 *
 * Actores (sprint 13, T6): `actors=showcase` (los `GM` de `fixtures/scenarios/actors-showcase.jsonl`)
 * o `actors=<n>` (n actores sintéticos en celdas caminables); `names=1` (`showAllNames`),
 * `group=1` (`viewAllMonstersInGroup`), `probe=<celda>` también sirve para el hover de un actor,
 * `mip=1` (mipmaps en las páginas de sprites) y `sprite=<gfx>&symbol=<clave>&scale=<s>` (un solo
 * sprite sobre fondo transparente, para medir el remuestreo de piezas reducidas).
 */

import {
  createSpriteLibrary,
  createTileLibrary,
  type SpriteLibrary,
} from "@dc/assets-runtime";
import type { WorldActorModel, WorldMapModel } from "@dc/game-core";
import {
  cellToScreen,
  decodeMapData,
  decryptMapData,
} from "@dc/game-core/rules";
import {
  clientFrame,
  createWorldView,
  fitStage,
  type SceneStats,
  type WorldEvent,
} from "@dc/world";

import {
  actorsFromLines,
  loadActorLang,
  showcaseLines,
  syntheticLines,
} from "./actors";
import { renderSingleSprite } from "./single";

interface Review {
  done: boolean;
  error?: string;
  warnings: string[];
  stats: SceneStats[];
  fps?: number;
  gl?: string;
  /** Punto del lienzo sobre la celda `probe` (10 px de Flash por encima de su centro). */
  probe?: { x: number; y: number };
  events: Array<[string, number | null, number | undefined, number]>;
  map?: { id: number; width: number; height: number; backgroundId: number };
  /** Actores del modelo y memoria de la biblioteca de sprites (sprint 13). */
  actors?: number;
  sprites?: ReturnType<SpriteLibrary["memory"]>;
  /** Eventos `end`/`sound` recibidos durante la medida de fps. */
  animEvents?: number;
  /** Punto del lienzo sobre cada actor (centro de su celda, 30 px por encima). */
  actorProbes?: Record<number, { x: number; y: number }>;
}

declare global {
  interface Window {
    __review: Review;
  }
}

const review: Review = { done: false, warnings: [], stats: [], events: [] };
window.__review = review;

async function json<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return (await res.json()) as T;
}

interface AssetMap {
  id: number;
  width: number;
  height: number;
  backgroundNum: number;
  keyed: boolean;
  mapData: string;
}

async function loadModel(params: URLSearchParams): Promise<WorldMapModel> {
  const file = params.get("file");
  let id: number;
  let width: number;
  let height: number;
  let backgroundId: number;
  let plain: string;
  if (file !== null) {
    const m = await json<AssetMap>(`/assets/maps/${file}`);
    if (m.keyed) throw new Error(`${file} lleva clave: usa un fixture`);
    ({ id, width, height } = m);
    backgroundId = m.backgroundNum;
    plain = m.mapData;
  } else {
    id = Number(params.get("map"));
    const fx = await json<{
      date: string;
      width: number;
      height: number;
      keyHex: string;
      mapDataHex: string;
    }>(`/fixtures/maps/${id}.json`);
    // El fondo no viene en el fixture: sale del mapa exportado por el pipeline (si existe).
    const meta = await json<AssetMap>(
      `/assets/maps/${id}_${fx.date}X.json`,
    ).catch(() => undefined);
    ({ width, height } = fx);
    backgroundId = meta?.backgroundNum ?? 0;
    plain = decryptMapData(fx.mapDataHex, fx.keyHex);
  }
  const frames = new Map<number, number>();
  const interactive = new Map<number, boolean>();
  for (const entry of (params.get("gdf") ?? "").split(",")) {
    if (entry === "") continue;
    const [c, f, i] = entry.split(";");
    frames.set(Number(c), Number(f));
    if (i !== undefined) interactive.set(Number(c), i === "1");
  }
  let cells = decodeMapData(plain);
  const anim = Number(params.get("anim") ?? "0");
  if (anim > 0) cells = withAnimatedObjects(cells, anim);
  return {
    mapId: id,
    width,
    height,
    cellCount: cells.length,
    backgroundId,
    cells,
    objectFrames: frames,
    objectInteractive: interactive,
  };
}

/** Objetos animados reales (`anim_loop` y `anim_child` de muchos frames) para la prueba de 60 fps. */
const ANIMATED_IDS = [26, 242, 448, 591, 208, 563, 210, 564];

function withAnimatedObjects(
  cells: ReturnType<typeof decodeMapData>,
  count: number,
): ReturnType<typeof decodeMapData> {
  const out = [...cells];
  let placed = 0;
  for (let id = 40; id < out.length && placed < count; id += 23) {
    const cell = out[id];
    if (cell === undefined || cell.active !== 1) continue;
    out[id] = {
      ...cell,
      layerObject2Num: ANIMATED_IDS[placed % ANIMATED_IDS.length] ?? 26,
      layerObject2Flip: 0,
      layerObject2Interactive: 0,
    };
    placed++;
  }
  return out;
}

/** Celdas caminables sin objeto de capa 2, repartidas por el mapa (actores sintéticos). */
function walkableCells(model: WorldMapModel): number[] {
  const all: number[] = [];
  model.cells.forEach((c, i) => {
    if (c.active === 1 && c.movement > 1 && c.layerObject2Num === 0) {
      all.push(i);
    }
  });
  // Una de cada tres, para que no se amontonen; luego el resto si hacen falta más.
  const spread = all.filter((_, i) => i % 3 === 0);
  return [...spread, ...all.filter((_, i) => i % 3 !== 0)];
}

function glRenderer(): string {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (gl === null) return "sin WebGL2";
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  return String(
    gl.getParameter(ext === null ? gl.RENDERER : ext.UNMASKED_RENDERER_WEBGL),
  );
}

function measureFps(ms: number): Promise<number> {
  return new Promise((resolve) => {
    let frames = 0;
    const start = performance.now();
    const step = (now: number) => {
      frames++;
      if (now - start >= ms) resolve((frames * 1000) / (now - start));
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

async function run(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const warn = (m: string) => review.warnings.push(m);
  review.gl = glRenderer();
  const mipmaps = params.get("mip") === "1";
  const spriteParam = params.get("sprite");
  if (spriteParam !== null) {
    await renderSingleSprite(params, warn, mipmaps);
    return;
  }
  const assets = createTileLibrary("/assets/", { warn });
  const model = await loadModel(params);
  review.map = {
    id: model.mapId,
    width: model.width,
    height: model.height,
    backgroundId: model.backgroundId,
  };
  const actorsParam = params.get("actors");
  let sprites: SpriteLibrary | undefined;
  let actors: ReadonlyMap<number, WorldActorModel> = new Map();
  if (actorsParam !== null) {
    sprites = createSpriteLibrary("/assets/", { warn, mipmaps });
    const lang = await loadActorLang();
    const lines =
      actorsParam === "showcase"
        ? await showcaseLines()
        : syntheticLines(walkableCells(model), Number(actorsParam));
    actors = actorsFromLines(lines, lang);
    review.actors = actors.size;
  }
  const view = createWorldView(
    {
      animate: params.get("animate") === "1",
      showGrid: params.get("grid") === "1",
      assets,
      ...(sprites === undefined ? {} : { sprites }),
      showAllNames: params.get("names") === "1",
      viewAllMonstersInGroup: params.get("group") === "1",
    },
    { onSceneBuilt: (s) => review.stats.push(s), warn },
  );
  for (const name of [
    "cellClick",
    "cellHover",
    "objectClick",
    "actorClick",
    "actorHover",
  ] as const) {
    view.on(name, (e: WorldEvent) =>
      review.events.push([name, e.cellId, e.gfxId ?? e.actorId, e.button]),
    );
  }
  let animEvents = 0;
  view.onActorAnimEvent(() => {
    animEvents++;
  });
  const host = document.getElementById("world");
  if (host === null) throw new Error("falta #world");
  await view.mount(host);
  const session = { sessionId: "review", map: model, actors, fight: null };
  view.showSession(session);
  await view.sceneReady();
  // Segunda construcción con las texturas ya cargadas (criterio de 50 ms del sprint).
  view.showSession(session);
  await view.sceneReady();
  const zoom = Number(params.get("zoom") ?? "1");
  if (zoom !== 1) view.setZoom(zoom);
  const probe = params.get("probe");
  if (probe !== null) {
    const cell = Number(probe);
    const p = cellToScreen(
      cell,
      model.width,
      model.cells[cell]?.groundLevel ?? 7,
    );
    const fit = fitStage(host.clientWidth, host.clientHeight);
    const frame = clientFrame(model.width, model.height);
    review.probe = {
      x: fit.originX + (frame.offsetX + p.x * frame.zoom) * fit.scale,
      y: fit.originY + (frame.offsetY + (p.y - 10) * frame.zoom) * fit.scale,
    };
  }
  if (actors.size > 0) {
    const fit = fitStage(host.clientWidth, host.clientHeight);
    const frame = clientFrame(model.width, model.height);
    review.actorProbes = {};
    for (const a of actors.values()) {
      const p = cellToScreen(
        a.cell,
        model.width,
        model.cells[a.cell]?.groundLevel ?? 7,
      );
      review.actorProbes[a.id] = {
        x: fit.originX + (frame.offsetX + p.x * frame.zoom) * fit.scale,
        y: fit.originY + (frame.offsetY + (p.y - 30) * frame.zoom) * fit.scale,
      };
    }
  }
  const fpsMs = Number(params.get("fps") ?? "0");
  if (fpsMs > 0) {
    // Primera vuelta de calentamiento: sube a la GPU las páginas que usan los frames animados.
    await measureFps(fpsMs);
    animEvents = 0;
    review.fps = await measureFps(fpsMs);
    review.animEvents = animEvents;
  }
  if (sprites !== undefined) review.sprites = sprites.memory();
  // Dos fotogramas para que el lienzo tenga la escena pintada.
  await new Promise((r) =>
    requestAnimationFrame(() => requestAnimationFrame(r)),
  );
}

run()
  .catch((error: unknown) => {
    review.error =
      error instanceof Error ? (error.stack ?? error.message) : String(error);
  })
  .finally(() => {
    review.done = true;
  });
