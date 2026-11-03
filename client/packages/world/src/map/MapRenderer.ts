/**
 * Escena de un mapa por capas (sprint 12, T5). Construye el árbol `map > (maskShape, masked[...],
 * overlay)` del README §3 a partir de un `WorldMapModel` con las texturas ya cargadas, anima los
 * `anim_*`, aplica `GDF` sin reconstruir y resuelve el área de clic y el hover de los objetos de
 * capa 2. No conoce la cámara ni el DOM: `WorldView` lo coloca y le pasa los puntos del mapa.
 *
 * Los objetos `composed` (sprint 13, T10, README §15.14) se dibujan con un `PartsClip` de `_root`
 * cuando hay `sprites`, en lugar de sus frames horneados.
 *
 * Fuentes: VERIFICADO-CLIENTE `ank/battlefield/MapHandler.as:54-470, 798-834`,
 * `mc/Container.as:68-100` (máscara), `mc/InteractiveObject.as:18-31` (hover).
 */

import {
  MODERN_SUN_OBJECT,
  type SpriteLibrary,
  type SpriteMeta,
  type TileInfo,
  type TileLayer,
  type TileLibrary,
} from "@dc/assets-runtime";
import type { WorldMapModel } from "@dc/game-core";
import { type CellData, cellPolygon, cellToScreen } from "@dc/game-core/rules";
import {
  Container,
  type Filter,
  Graphics,
  Polygon,
  Rectangle,
  Sprite,
  type Texture,
} from "pixi.js";

import {
  FRIGOST_HIT_RECT,
  FRIGOST_RESOURCE_GFX,
  GRID_ALPHA,
  GRID_COLOR,
  LAYER_ORDER,
  MANUAL_HIT_OBJECT,
  MANUAL_HIT_POLYGON,
  MASKED_LAYERS,
  object2ZIndex,
  TACTIC_BACKGROUND_COLOR,
  TACTIC_FALLBACK_COLORS,
  TILE_FPS,
  Z_MODERN_FOREGROUND,
  Z_MODERN_SUN,
} from "../layers";
import { PartsClip } from "../sprite/PartsClip";
import type { WorldLayerName, WorldLayers } from "../types";
import { defaultMaskBounds, type MaskBounds, modernMaskBounds } from "./modern";
import {
  effectiveInteractive,
  groundFrame,
  groundTransform,
  type HitShape,
  hitContains,
  object1Frame,
  object1Transform,
  object2Frame,
  object2Transform,
  type PieceFrame,
  type PieceTransform,
  tileHitRect,
} from "./placement";

export interface MapRendererOptions {
  /** `false`: todo queda en su frame inicial y `tick` no cambia texturas. */
  animate: boolean;
  showGrid: boolean;
  /** Avisos propios del renderer (no los de la biblioteca); por defecto `console.warn`. */
  warn?: (message: string) => void;
  /**
   * Biblioteca de sprites: con ella, los objetos `composed` se dibujan por piezas (README §15.14;
   * `preloadMap` con la misma biblioteca ya subió sus páginas). Sin ella, horneados.
   */
  sprites?: SpriteLibrary;
  /**
   * Sprint 29 (T13, README §18): mapa moderno de Demonis. La `TileLibrary` del constructor es ya
   * la del mapa; esto añade su primer plano y los soles (de `sunTiles`, la biblioteca global).
   */
  modern?: ModernSceneDecor;
}

/** Primer plano y soles de un mapa moderno (README §18). */
export interface ModernSceneDecor {
  /** Objeto de la biblioteca del mapa con el primer plano, o `null`. */
  foregroundObject: number | null;
  /** Celdas con sol, en el orden del loader (`zIndex = Z_MODERN_SUN + i`). */
  suns: readonly number[];
  /** Biblioteca global: el sol es su objeto `MODERN_SUN_OBJECT` (1030). */
  sunTiles: TileLibrary;
}

/**
 * Sprint 34 (T2, README §20): celdas del modo táctico que pinta `MapRenderer.setTactic`. `cells`
 * es la salida de `tacticCells` sobre `MapRenderer.map` y `changed` los ids que transformó (las
 * claves de su copia). Las baldosas salen de `tiles` (la biblioteca global: en un mapa moderno la
 * del renderer es la del mapa) y deben estar cargadas.
 */
export interface TacticScene {
  cells: readonly CellData[];
  changed: readonly number[];
  tiles: TileLibrary;
}

/** Lo que el modo táctico tiene pintado (diagnóstico y tests). */
export interface TacticDrawn {
  /** Celdas sustituidas por baldosas. */
  cells: number;
  /** Baldosas de objeto 1 dibujadas como color plano (id ausente de `tiles.json`). */
  fallback: number;
  /** Ids de baldosa de objeto 1 y 2 pintados, sin repetir y en orden creciente. */
  ids: number[];
}

/** Estado vivo del modo táctico en una escena. */
interface TacticState {
  /** Nodos propios del modo (fondo plano y baldosas); se destruyen al salir. */
  nodes: Container[];
  /** Nodos originales ocultos y su visibilidad de antes. */
  hidden: Array<[Container, boolean]>;
  /** Celdas cuyo objeto de capa 2 original queda fuera (sin clic ni hover). */
  cells: ReadonlySet<number>;
  drawn: TacticDrawn;
}

/** Animación única de un objeto compuesto (`tiles/composed/<id>/`, sprint 13 T9). */
export const COMPOSED_ANIM = "_root";

/** Objeto de capa 2 colocado: lo que necesitan el hover, el clic y `GDF`. */
interface Object2Entry {
  cell: number;
  gfxId: number;
  node: Container;
  /** `null` en los recursos de Frigost, el objeto manual y los compuestos. */
  sprite: Sprite | null;
  /** Objeto compuesto dibujado por piezas (T10); `null` en el resto. */
  clip: ComposedClip | null;
  info: TileInfo | undefined;
  x: number;
  y: number;
  flip: boolean;
  hit: HitShape;
  interactive: boolean;
  /** Frame de `GDF` recibido, si lo hay. */
  gdfFrame: number | undefined;
}

/** `PartsClip` de un objeto compuesto con el frame de raíz fijado por `GDF` (`null` = animado). */
interface ComposedClip {
  clip: PartsClip;
  rootFrame: number | null;
}

interface AnimEntry {
  sprite: Sprite;
  layer: TileLayer;
  id: number;
  frames: number;
  fps: number;
  current: number;
}

/** Ids de suelo y de objeto que necesita el mapa (celdas activas). */
export function mapTextureIds(map: WorldMapModel): {
  ground: Set<number>;
  object: Set<number>;
} {
  const ground = new Set<number>();
  const object = new Set<number>();
  for (const cell of map.cells) {
    if (cell.active !== 1) continue;
    if (cell.layerGroundNum !== 0) ground.add(cell.layerGroundNum);
    if (cell.layerObject1Num !== 0) object.add(cell.layerObject1Num);
    if (cell.layerObject2Num !== 0) object.add(cell.layerObject2Num);
  }
  return { ground, object };
}

/** Meta por piezas de un objeto compuesto, o `undefined` si no la hay (se dibuja horneado). */
function composedMeta(
  sprites: SpriteLibrary | undefined,
  info: TileInfo,
  gfxId: number,
): SpriteMeta | undefined {
  if (sprites === undefined || info.composed !== true) return undefined;
  const meta = sprites.meta("object", gfxId);
  if (meta == null || meta.anims[COMPOSED_ANIM] === undefined) return undefined;
  return meta;
}

/**
 * Carga todo lo que la escena del mapa va a pedir y lo retiene a nombre de `owner` hasta
 * `tiles.release(owner)` (y `sprites.release(owner)`; README §8, «Memoria de vídeo»). Con
 * `sprites`, un objeto `composed` sube las páginas de piezas de `_root` y no sus frames horneados;
 * si su meta falta, se cargan los horneados (README §15.14). Nunca rechaza (las bibliotecas avisan).
 */
export async function preloadMap(
  map: WorldMapModel,
  tiles: TileLibrary,
  owner?: object,
  sprites?: SpriteLibrary,
): Promise<void> {
  const ids = mapTextureIds(map);
  const composed: number[] = [];
  if (sprites !== undefined) {
    // `ready` rechaza si falla la lectura: entonces `info` no sabe nada y todo va horneado.
    await tiles.ready().catch(() => {});
    for (const id of ids.object) {
      if (tiles.info("object", id)?.composed === true) composed.push(id);
    }
    for (const id of composed) ids.object.delete(id);
  }
  const loadComposed = async (): Promise<void> => {
    if (sprites === undefined || composed.length === 0) return;
    // `loadAnims` exige dueño: sin el de la escena, uno propio que se suelta al terminar (queda
    // en la caché, como un `tiles.load` sin dueño).
    const spriteOwner = owner ?? {};
    await Promise.all(
      composed.map((id) =>
        sprites.loadAnims("object", id, [COMPOSED_ANIM], spriteOwner),
      ),
    );
    if (owner === undefined) sprites.release(spriteOwner);
    const baked = composed.filter((id) => {
      const info = tiles.info("object", id);
      return (
        info === undefined || composedMeta(sprites, info, id) === undefined
      );
    });
    if (baked.length > 0) await tiles.load("object", baked, owner);
  };
  await Promise.all([
    tiles.load("ground", ids.ground, owner),
    tiles.load("object", ids.object, owner),
    tiles.loadBackground(map.mapId, map.backgroundId, owner),
    loadComposed(),
  ]);
}

/**
 * Cambia la textura de un sprite y copia su ancla (README §5, «Ancla»): 1.786 texturas tienen un
 * ancla distinta de la del frame 1 de su símbolo. Un símbolo vacío (tamaño 0, ancla `null` en el
 * atlas) se oculta.
 */
export function setSpriteTexture(sprite: Sprite, texture: Texture): void {
  sprite.texture = texture;
  const a = texture.defaultAnchor;
  const ax = a !== undefined && Number.isFinite(a.x) ? a.x : 0;
  const ay = a !== undefined && Number.isFinite(a.y) ? a.y : 0;
  sprite.anchor.set(ax, ay);
  sprite.visible = texture.orig.width > 0 && texture.orig.height > 0;
}

/**
 * Color plano de una baldosa táctica de objeto 1 sin símbolo (`TACTIC_FALLBACK_COLORS`, por el
 * último dígito de `getTacticGfx`), o `null` si no es una baldosa con color (10002 es un
 * símbolo vacío: no se pinta).
 */
function tacticFallbackColor(id: number): number | null {
  if (id === 10002) return null;
  const type = id % 10;
  return type === 0 || type === 1 || type === 3
    ? TACTIC_FALLBACK_COLORS[type]
    : null;
}

function applyTransform(node: Container, t: PieceTransform): void {
  node.rotation = t.rotation;
  node.scale.set(t.scaleX, t.scaleY);
}

export class MapRenderer {
  /** Contenedor `map` del README §3: `WorldView` le pone `clientOffset` y `clientZoom`. */
  readonly root: Container;
  readonly map: WorldMapModel;
  private readonly containers: Record<WorldLayerName, Container>;
  private readonly maskShape: Graphics;
  private readonly masked: Container;
  /** Rectángulo de la máscara en el espacio del mapa (picking y cámara). */
  readonly mask: MaskBounds;
  private readonly tiles: TileLibrary;
  private readonly options: MapRendererOptions;
  private readonly objects = new Map<number, Object2Entry>();
  /** Objetos de capa 2 de id de celda mayor a menor (= `zIndex` mayor primero). */
  private objectOrder: Object2Entry[] = [];
  private readonly anims = new Map<Sprite, AnimEntry>();
  /** Objetos compuestos dibujados (capas 1 y 2); se avanzan en `tick` si `animate`. */
  private readonly clips = new Set<PartsClip>();
  /** Último `t` de `tick` (ms desde el montaje): un clip rehecho por `GDF` se pone al día con él. */
  private lastT = 0;
  private readonly warned = new Set<string>();
  private hovered: Object2Entry | null = null;
  private destroyed = false;
  /** Fondo, suelo y objeto 1 por celda, y piezas del mapa moderno (para el modo táctico). */
  private background: Sprite | null = null;
  private readonly groundNodes = new Map<number, Container>();
  private readonly object1Nodes = new Map<number, Container>();
  private readonly modernNodes: Container[] = [];
  private showGrid: boolean;
  private tactic: TacticState | null = null;

  constructor(
    map: WorldMapModel,
    tiles: TileLibrary,
    options: MapRendererOptions,
  ) {
    this.map = map;
    this.tiles = tiles;
    this.options = options;
    this.showGrid = options.showGrid;

    this.root = new Container({ label: "map" });
    this.maskShape = new Graphics({ label: "maskShape" });
    this.masked = new Container({ label: "masked" });
    const containers = {} as Record<WorldLayerName, Container>;
    for (const name of LAYER_ORDER) {
      containers[name] = new Container({ label: name });
    }
    this.containers = containers;
    containers.object2.sortableChildren = true;
    for (const name of MASKED_LAYERS) this.masked.addChild(containers[name]);
    this.root.addChild(this.maskShape, this.masked, containers.overlay);

    // Sprint 29 (T13): en un mapa moderno la máscara es el rectángulo `bounds` del loader.
    this.mask =
      options.modern !== undefined
        ? modernMaskBounds(map)
        : defaultMaskBounds(map);
    const m = this.mask;
    this.maskShape
      .rect(m.left, m.top, m.right - m.left, m.bottom - m.top)
      .fill(0xffffff);
    this.masked.mask = this.maskShape;
    this.root.eventMode = "none";

    this.buildBackground();
    this.buildCells();
    if (options.modern !== undefined) this.buildModern(options.modern);
    this.buildGrid();
    containers.grid.visible = options.showGrid;
  }

  /** Contenedores de capa (interno: sprints 13, 14 y 18; README §3). */
  layers(): WorldLayers {
    return this.containers;
  }

  setGridVisible(on: boolean): void {
    this.showGrid = on;
    // El Flash quita la rejilla en modo táctico (`Battlefield.activateTacticMode`, `:146-151`).
    this.containers.grid.visible = on && this.tactic === null;
  }

  /**
   * Sprint 34 (T2, README §20): modo táctico sin reconstruir la escena (`MapHandler.tacticMode`).
   * Con `scene`, oculta el fondo (lo sustituye un color plano: el 631 no existe), el primer plano y
   * los soles de un mapa moderno, la rejilla, y el suelo y los objetos de cada celda de `changed`,
   * y pinta en su lugar las baldosas de `scene.cells` con las reglas de §5 (`object1` y `object2`
   * con su `zIndex`). Los actores, marcas y efectos no se tocan y siguen encima. Con `null`,
   * destruye lo pintado y devuelve la visibilidad de antes. Llamarlo con otra escena la sustituye.
   */
  setTactic(scene: TacticScene | null): void {
    if (this.destroyed) return;
    this.clearTactic();
    if (scene === null) return;
    const { ground, object1, object2 } = this.containers;
    const hidden: Array<[Container, boolean]> = [];
    const hide = (node: Container | null | undefined): void => {
      if (node == null) return;
      hidden.push([node, node.visible]);
      node.visible = false;
    };
    hide(this.background);
    for (const node of this.modernNodes) hide(node);
    const nodes: Container[] = [];
    const m = this.mask;
    const bg = new Graphics({ label: "tacticBackground" })
      .rect(m.left, m.top, m.right - m.left, m.bottom - m.top)
      .fill(TACTIC_BACKGROUND_COLOR);
    ground.addChildAt(bg, 0);
    nodes.push(bg);
    const ids = new Set<number>();
    let fallback = 0;
    const cells = new Set<number>();
    const { width, mapId } = this.map;
    for (const id of scene.changed) {
      const cell = scene.cells[id];
      if (cell === undefined || cell.active !== 1) continue;
      cells.add(id);
      hide(this.groundNodes.get(id));
      hide(this.object1Nodes.get(id));
      const entry = this.objects.get(id);
      if (entry !== undefined) {
        hide(entry.node);
        if (this.hovered === entry) this.setHover(null, null);
      }
      const pos = cellToScreen(id, width, cell.groundLevel);
      if (cell.layerObject1Num !== 0) {
        ids.add(cell.layerObject1Num);
        const info = scene.tiles.info("object", cell.layerObject1Num);
        const tex =
          info === undefined
            ? undefined
            : scene.tiles.texture(
                "object",
                cell.layerObject1Num,
                object1Frame(info, mapId, id).index,
              );
        let node: Container | undefined;
        if (tex !== undefined) {
          const sprite = new Sprite();
          setSpriteTexture(sprite, tex);
          node = sprite;
        } else {
          const color = tacticFallbackColor(cell.layerObject1Num);
          if (color !== null) {
            fallback++;
            this.warnOnce(
              `tactic:${cell.layerObject1Num}`,
              `world: falta la baldosa táctica ${cell.layerObject1Num} en tiles.json; se pinta un color plano`,
            );
            const p = cellPolygon({ width, cells: scene.cells }, id);
            node = new Graphics()
              .poly(
                p.flatMap((v) => [v.x - pos.x, v.y - pos.y]),
                true,
              )
              .fill(color);
          }
        }
        if (node !== undefined) {
          node.label = `tactic1:${id}`;
          node.position.set(pos.x, pos.y);
          if (tex !== undefined) applyTransform(node, object1Transform(cell));
          object1.addChild(node);
          nodes.push(node);
        }
      }
      if (cell.layerObject2Num !== 0) {
        ids.add(cell.layerObject2Num);
        const info = scene.tiles.info("object", cell.layerObject2Num);
        // Sin símbolo (objeto 2 de 313 subáreas con «ColorfulTactic») no se dibuja nada, como en
        // el Flash: el objeto 2 no tiene color plano.
        const tex =
          info === undefined
            ? undefined
            : scene.tiles.texture(
                "object",
                cell.layerObject2Num,
                object2Frame(info, mapId, id, undefined).index,
              );
        if (tex !== undefined) {
          const sprite = new Sprite({ label: `tactic2:${id}` });
          setSpriteTexture(sprite, tex);
          sprite.position.set(pos.x, pos.y);
          applyTransform(sprite, object2Transform(cell));
          sprite.zIndex = object2ZIndex(id);
          object2.addChild(sprite);
          nodes.push(sprite);
        }
      }
    }
    this.tactic = {
      nodes,
      hidden,
      cells,
      drawn: {
        cells: cells.size,
        fallback,
        ids: [...ids].sort((a, b) => a - b),
      },
    };
    this.containers.grid.visible = false;
  }

  /** Lo pintado por el modo táctico, o `null` fuera de él. */
  tacticDrawn(): TacticDrawn | null {
    return this.tactic === null ? null : { ...this.tactic.drawn };
  }

  private clearTactic(): void {
    const t = this.tactic;
    if (t === null) return;
    this.tactic = null;
    for (const node of t.nodes) node.destroy();
    for (const [node, visible] of t.hidden) node.visible = visible;
    this.containers.grid.visible = this.showGrid;
  }

  /**
   * Sprint 30 (T8): filtro del ciclo día/noche sobre `masked` (mapa y actores, sin `overlay`);
   * `null` lo quita. Equivale a `Battlefield.setColor` sobre `_mcMainContainer` del Flash.
   */
  setDaylightFilter(filter: Filter | null): void {
    this.masked.filters = filter === null ? null : [filter];
  }

  /** Prueba de continuidad (`map/neighbors.ts`): sin recorte, para que se vean los vecinos. */
  unmask(): void {
    this.masked.mask = null;
    this.maskShape.visible = false;
  }

  /**
   * `GDF` sobre la escena construida: cambia la textura (y el ancla) del objeto de capa 2 de la
   * celda y su interactividad; nada más. `interactive` ausente = el bit de la celda.
   */
  setObjectFrame(
    cellId: number,
    frame: number,
    interactive: boolean | undefined,
  ): void {
    const entry = this.objects.get(cellId);
    if (entry === undefined) return;
    entry.gdfFrame = frame;
    entry.interactive =
      interactive ?? this.map.cells[cellId]?.layerObject2Interactive === 1;
    if (!entry.interactive && this.hovered === entry) this.setHover(null, null);
    if (entry.info === undefined) return;
    const pf = object2Frame(entry.info, this.map.mapId, cellId, frame);
    if (entry.clip !== null) {
      this.showComposedFrame(entry.clip, pf);
      return;
    }
    if (entry.sprite === null) return;
    this.showFrame(entry.sprite, "object", entry.gfxId, entry.info, pf);
  }

  /** Avanza las animaciones a `tMs` desde el montaje (todas en fase, README §7). */
  tick(tMs: number): void {
    if (!this.options.animate || this.destroyed) return;
    this.lastT = tMs;
    // Sin eventos en sus pistas (T9): el resultado del tick no lleva nada que entregar.
    for (const clip of this.clips) clip.tick(tMs);
    for (const a of this.anims.values()) {
      const n = (Math.floor((tMs * a.fps) / 1000) % a.frames) + 1;
      if (n === a.current) continue;
      const tex = this.tiles.texture(a.layer, a.id, n);
      if (tex === undefined) continue;
      a.current = n;
      setSpriteTexture(a.sprite, tex);
    }
  }

  /** Número de piezas animadas (diagnóstico y rendimiento). */
  get animatedCount(): number {
    return this.anims.size + (this.options.animate ? this.clips.size : 0);
  }

  /** Objetos dibujados por piezas (diagnóstico y tests). */
  get composedCount(): number {
    return this.clips.size;
  }

  /**
   * Objeto de capa 2 interactivo bajo el punto `(x, y)` del mapa: el de mayor `zIndex` cuya área
   * de clic (en coordenadas locales, con el espejo) contiene el punto; `null` si ninguno.
   */
  objectAt(x: number, y: number): { cellId: number; gfxId: number } | null {
    const tacticCells = this.tactic?.cells;
    for (const e of this.objectOrder) {
      if (!e.interactive) continue;
      // Sprint 34: en modo táctico el objeto original de la celda no se ve ni recibe el clic.
      if (tacticCells?.has(e.cell) === true) continue;
      const lx = (x - e.x) * (e.flip ? -1 : 1);
      const ly = y - e.y;
      if (hitContains(e.hit, lx, ly)) return { cellId: e.cell, gfxId: e.gfxId };
    }
    return null;
  }

  /** Hover del objeto de capa 2 de `cellId` (o ninguno) con el filtro del `WorldView`. */
  setHover(cellId: number | null, filter: Filter | null): void {
    const next = cellId === null ? null : (this.objects.get(cellId) ?? null);
    const target =
      next?.interactive === true && this.tactic?.cells.has(next.cell) !== true
        ? next
        : null;
    if (target === this.hovered) return;
    if (this.hovered !== null) this.hovered.node.filters = null;
    this.hovered = target;
    if (target !== null && filter !== null) target.node.filters = [filter];
  }

  get hoveredCell(): number | null {
    return this.hovered?.cell ?? null;
  }

  /** Destruye la escena sin tocar texturas (son de la `TileLibrary`, README §12). */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.tactic = null;
    this.groundNodes.clear();
    this.object1Nodes.clear();
    this.modernNodes.length = 0;
    this.background = null;
    if (this.hovered !== null) this.hovered.node.filters = null;
    this.hovered = null;
    this.anims.clear();
    for (const clip of this.clips) clip.destroy();
    this.clips.clear();
    this.objects.clear();
    this.objectOrder = [];
    this.root.destroy({ children: true });
  }

  // ---- Construcción ----

  private warnOnce(key: string, message: string): void {
    if (this.warned.has(key)) return;
    this.warned.add(key);
    (this.options.warn ?? ((m: string) => console.warn(m)))(message);
  }

  private buildBackground(): void {
    const { mapId, backgroundId } = this.map;
    if (backgroundId === 0) return;
    const bg = this.tiles.background(mapId, backgroundId);
    if (bg === undefined) return;
    const sprite = new Sprite({ texture: bg.texture, label: "background" });
    sprite.anchor.set(0, 0);
    sprite.position.set(-bg.originPx[0], -bg.originPx[1]);
    sprite.setSize(bg.sizePx[0], bg.sizePx[1]);
    this.containers.ground.addChild(sprite);
    this.background = sprite;
  }

  /**
   * Primera textura de una pieza. `undefined` si el id no existe (la biblioteca avisa) o si su
   * página no se pudo cargar.
   */
  private pieceSprite(
    layer: TileLayer,
    id: number,
    info: TileInfo,
    pf: PieceFrame,
  ): Sprite | undefined {
    const tex = this.tiles.texture(layer, id, pf.index);
    if (tex === undefined) return undefined;
    const sprite = new Sprite();
    setSpriteTexture(sprite, tex);
    if (pf.animated && this.options.animate) {
      this.anims.set(sprite, {
        sprite,
        layer,
        id,
        frames: info.frames,
        fps: info.fps ?? TILE_FPS,
        current: pf.index,
      });
    }
    return sprite;
  }

  /** Cambia el frame de un sprite ya colocado y lo apunta o lo saca de las animaciones. */
  private showFrame(
    sprite: Sprite,
    layer: TileLayer,
    id: number,
    info: TileInfo,
    pf: PieceFrame,
  ): void {
    if (pf.animated && this.options.animate) {
      const a = this.anims.get(sprite);
      if (a === undefined) {
        this.anims.set(sprite, {
          sprite,
          layer,
          id,
          frames: info.frames,
          fps: info.fps ?? TILE_FPS,
          current: -1,
        });
      }
      return;
    }
    this.anims.delete(sprite);
    const tex = this.tiles.texture(layer, id, pf.index);
    if (tex !== undefined) setSpriteTexture(sprite, tex);
  }

  /**
   * Objeto compuesto (README §15.14): `PartsClip` de `_root` dentro de un contenedor que lleva la
   * posición y las transformaciones de §5 (el (0,0) de `_root` es el ancla del horneado). El tick
   * `n` es el frame horneado `n + 1`: se arranca en `t = 0` y el siguiente `tick` lo pone al día.
   * `undefined` si no hay meta (se dibuja horneado).
   */
  private composedNode(
    gfxId: number,
    info: TileInfo,
    pf: PieceFrame,
  ): { node: Container; clip: ComposedClip } | undefined {
    const sprites = this.options.sprites;
    const meta = composedMeta(sprites, info, gfxId);
    if (sprites === undefined || meta === undefined) return undefined;
    const clip = new PartsClip({
      meta,
      texture: (name) => sprites.texture("object", gfxId, name),
      ...(this.options.warn !== undefined ? { warn: this.options.warn } : {}),
    });
    const entry: ComposedClip = { clip, rootFrame: null };
    this.showComposedFrame(entry, pf);
    this.clips.add(clip);
    const node = new Container();
    node.addChild(clip.root);
    return { node, clip: entry };
  }

  /**
   * Frame de un objeto compuesto: animado, o con la raíz parada en `pf.index - 1` y las subs
   * siguiendo (`GDF` sobre un `anim_loop` sin hijo; un `anim_child` sigue animado, §5).
   */
  private showComposedFrame(entry: ComposedClip, pf: PieceFrame): void {
    const rootFrame = pf.animated ? null : pf.index - 1;
    if (entry.clip.anim !== null && rootFrame === entry.rootFrame) return;
    entry.rootFrame = rootFrame;
    const animate = this.options.animate;
    entry.clip.play(
      COMPOSED_ANIM,
      0,
      rootFrame === null ? { animate } : { animate, rootFrame },
    );
    if (animate && this.lastT > 0) entry.clip.tick(this.lastT);
  }

  private infoOf(layer: TileLayer, id: number): TileInfo | undefined {
    const info = this.tiles.info(layer, id);
    // Sin entrada: `texture` deja el aviso de la biblioteca.
    if (info === undefined) this.tiles.texture(layer, id, 1);
    return info;
  }

  private buildCells(): void {
    const { mapId, width, cells } = this.map;
    const { ground, object1, object2 } = this.containers;
    for (let id = 0; id < cells.length; id++) {
      const cell = cells[id];
      if (cell === undefined || cell.active !== 1) continue;
      const pos = cellToScreen(id, width, cell.groundLevel);

      if (cell.layerGroundNum !== 0) {
        const info = this.infoOf("ground", cell.layerGroundNum);
        if (info?.isBackground === true) {
          this.warnOnce(
            `bg-ground:${cell.layerGroundNum}`,
            `world: el suelo ${cell.layerGroundNum} es un fondo suelto y no se dibuja como suelo (mapa ${mapId})`,
          );
        } else if (info !== undefined) {
          const pf = groundFrame(info, mapId, id, cell);
          const sprite = this.pieceSprite(
            "ground",
            cell.layerGroundNum,
            info,
            pf,
          );
          if (sprite !== undefined) {
            sprite.label = `ground:${id}`;
            sprite.position.set(pos.x, pos.y);
            applyTransform(sprite, groundTransform(cell));
            ground.addChild(sprite);
            this.groundNodes.set(id, sprite);
          }
        }
      }

      if (cell.layerObject1Num !== 0) {
        const info = this.infoOf("object", cell.layerObject1Num);
        if (info !== undefined) {
          const pf = object1Frame(info, mapId, id);
          const node =
            this.composedNode(cell.layerObject1Num, info, pf)?.node ??
            this.pieceSprite("object", cell.layerObject1Num, info, pf);
          if (node !== undefined) {
            node.label = `object1:${id}`;
            node.position.set(pos.x, pos.y);
            applyTransform(node, object1Transform(cell));
            object1.addChild(node);
            this.object1Nodes.set(id, node);
          }
        }
      }

      if (cell.layerObject2Num !== 0) {
        const entry = this.buildObject2(id, pos.x, pos.y);
        if (entry !== undefined) {
          object2.addChild(entry.node);
          this.objects.set(id, entry);
        }
      }
    }
    this.objectOrder = [...this.objects.values()].sort(
      (a, b) => b.cell - a.cell,
    );
  }

  private buildObject2(
    cellId: number,
    x: number,
    y: number,
  ): Object2Entry | undefined {
    const { mapId, cells } = this.map;
    const cell = cells[cellId];
    if (cell === undefined) return undefined;
    const gfxId = cell.layerObject2Num;
    const interactive = effectiveInteractive(this.map, cellId);
    const gdfFrame = this.map.objectFrames.get(cellId);

    // Recursos de Frigost y objeto manual: clip vacío con área de clic, sin símbolo ni espejo.
    const frigost = FRIGOST_RESOURCE_GFX.has(gfxId);
    const manual =
      mapId === MANUAL_HIT_OBJECT.mapId &&
      cellId === MANUAL_HIT_OBJECT.cellId &&
      gfxId === MANUAL_HIT_OBJECT.gfxId;
    if (frigost || manual) {
      const node = new Container({ label: `object2:${cellId}` });
      node.position.set(x, y);
      node.zIndex = object2ZIndex(cellId);
      const hit: HitShape = frigost
        ? { kind: "rect", ...FRIGOST_HIT_RECT }
        : { kind: "polygon", points: MANUAL_HIT_POLYGON };
      node.hitArea =
        hit.kind === "rect"
          ? new Rectangle(hit.x, hit.y, hit.width, hit.height)
          : new Polygon([...hit.points]);
      return {
        cell: cellId,
        gfxId,
        node,
        sprite: null,
        clip: null,
        info: undefined,
        x,
        y,
        flip: false,
        hit,
        interactive,
        gdfFrame,
      };
    }

    const info = this.infoOf("object", gfxId);
    // Sin símbolo el Flash deja la celda sin objeto (`layerObject2Num = 0`).
    if (info === undefined) return undefined;
    const pf = object2Frame(info, mapId, cellId, gdfFrame);
    const composed = this.composedNode(gfxId, info, pf);
    const sprite =
      composed === undefined
        ? this.pieceSprite("object", gfxId, info, pf)
        : undefined;
    const node: Container = composed?.node ?? sprite ?? new Container();
    node.label = `object2:${cellId}`;
    node.position.set(x, y);
    const t = object2Transform(cell);
    applyTransform(node, t);
    node.zIndex = object2ZIndex(cellId);
    return {
      cell: cellId,
      gfxId,
      node,
      sprite: sprite ?? null,
      clip: composed?.clip ?? null,
      info,
      x,
      y,
      flip: t.scaleX < 0,
      hit: tileHitRect(info),
      interactive,
      gdfFrame,
    };
  }

  /**
   * Soles y primer plano de un mapa moderno (README §18; `loader.swf`, `build` sustituido,
   * offsets `0x05a0` a `0x0877`): un `attachMovie("1030")` por celda de `suns` en la posición de la
   * celda, a profundidad `100000 + i`, y `foreground.swf` en `(0, 0)` a `1000000`, los dos en
   * `Object2` (encima de objetos y actores, dentro de la máscara). Sin clic ni hover.
   */
  private buildModern(decor: ModernSceneDecor): void {
    const { object2 } = this.containers;
    const { width, cells } = this.map;
    decor.suns.forEach((cellId, i) => {
      const cell = cells[cellId];
      if (cell === undefined) return;
      const tex = decor.sunTiles.texture("object", MODERN_SUN_OBJECT, 1);
      if (tex === undefined) return;
      const sprite = new Sprite({ label: `modernSun:${cellId}` });
      setSpriteTexture(sprite, tex);
      const pos = cellToScreen(cellId, width, cell.groundLevel);
      sprite.position.set(pos.x, pos.y);
      sprite.zIndex = Z_MODERN_SUN + i;
      object2.addChild(sprite);
      this.modernNodes.push(sprite);
    });
    if (decor.foregroundObject !== null) {
      const tex = this.tiles.texture("object", decor.foregroundObject, 1);
      if (tex !== undefined) {
        const sprite = new Sprite({ label: "modernForeground" });
        setSpriteTexture(sprite, tex);
        sprite.position.set(0, 0);
        sprite.zIndex = Z_MODERN_FOREGROUND;
        object2.addChild(sprite);
        this.modernNodes.push(sprite);
      }
    }
  }

  /** Celdas con sol del mapa moderno (vacío si no lo es); las usa la barra de borde (T8). */
  modernSuns(): readonly number[] {
    return this.options.modern?.suns ?? [];
  }

  /** Contorno de cada celda activa (`cellPolygon`), blanco al 30 %. */
  private buildGrid(): void {
    const g = new Graphics({ label: "gridLines" });
    let any = false;
    for (let id = 0; id < this.map.cells.length; id++) {
      if (this.map.cells[id]?.active !== 1) continue;
      const p = cellPolygon(this.map, id);
      g.poly(
        p.flatMap((v) => [v.x, v.y]),
        true,
      );
      any = true;
    }
    if (any) {
      g.stroke({ width: 1, color: GRID_COLOR, alpha: GRID_ALPHA });
    }
    this.containers.grid.addChild(g);
  }
}
