/**
 * Una línea de tiempo de un `SpriteMeta` dibujada en Pixi (sprint 13, T6). Genérico: lo usan
 * `ActorView` (cuerpo, capas de montura y jinete) y los objetos de mapa compuestos por piezas
 * (T10, `tiles/composed/<id>/`, animación `_root`). Semántica: `packages/world/README.md` §15.4 y
 * §15.5; `tools/pipeline/src/sprites/README.md` §9 y §12.
 *
 * API (lo que necesita quien lo usa):
 *
 * - `new PartsClip({ meta, texture, zoneColor?, holes?, seed?, warn? })`: no carga nada; las
 *   texturas que pida `texture(nombre)` tienen que estar subidas (`SpriteLibrary.loadAnims`). Una
 *   textura `undefined` deja su pieza oculta hasta el siguiente cambio de pose o `refresh()`.
 * - `play(clave, tMs, { animate, loop, lastAnim, rootFrame })`: empieza la animación `clave`
 *   (clave real de `meta.anims`, ya resuelta) en el instante `tMs` (ms del reloj del `WorldView`).
 *   Con `animate: false` queda en el frame 0 sin eventos ni reproductores; con `rootFrame`, la
 *   raíz queda parada en ese frame y las subs siguen (`GDF` de un objeto compuesto, T10).
 * - `tick(tMs)`: avanza todo (raíz y subs) hasta `tMs` y redibuja si cambió la pose. Devuelve los
 *   eventos `sound`/`end` ejecutados (de la raíz y de sus subs) y `switchTo` si un evento `anim`
 *   pidió otra animación: quien lo usa resuelve el símbolo y llama a `play(nueva, switchTo.atMs,
 *   { lastAnim })` y luego otra vez a `tick(tMs)`. Si lo ignora, la línea se queda parada (los
 *   objetos de mapa no tienen `anim`).
 * - `setMirrored(on)`: direcciones 3, 4 y 7 (huecos con `fix` usan `mf`).
 * - `refresh()`: vuelve a resolver colores, texturas y contenido de huecos (tras cambiar los
 *   colores, tras cargar un accesorio o tras subir una página que faltaba).
 * - `anchor("rider" | "carried")`: anclaje visible en la pose actual (también dentro de una sub),
 *   con la posición compuesta hasta `root` y la rotación y escala locales (`ml`).
 * - `bounds()`: `boundsPx` de la animación actual. `root`: el contenedor que se añade a la escena.
 * - `destroy()`: destruye contenedores y sprites (nunca texturas: son de la `SpriteLibrary`).
 *
 * Sin objetos nuevos por tick con la misma pose: las piezas se reutilizan de un pool y solo se
 * reasignan al cambiar de pose (los índices se resuelven al dibujar, pregunta 13-8).
 */

import type {
  BakedAnim,
  Bounds,
  ColorTransform,
  HoleDef,
  PartDef,
  PartsSpriteMeta,
  PartsTimeline,
  Place,
  PoseIndices,
  SpriteMeta,
  SubPlace,
  Zone,
  ZoneSource,
} from "@dc/assets-runtime";
import { matrixAt } from "@dc/assets-runtime";
import {
  type BLEND_MODES,
  Container,
  Matrix,
  type Sprite,
  type Texture,
} from "pixi.js";

import { type AnimOutEvent, AnimPlayer } from "../actors/animPlayer";
import { CxSprite } from "./cxBatcher";

/** Contenido de los huecos de accesorio (`h<id>`); lo pone quien usa el clip. */
export interface PartsClipHoles {
  /** El hueco tiene accesorio (la sub `hide` hermana se queda en el frame 1; si no, en el 0). */
  filled(def: HoleDef): boolean;
  /** Pone el contenido en `slot` (vaciado antes de llamar). Se llama al crear el hueco y en `refresh`. */
  fill(def: HoleDef, slot: Container): void;
}

export interface PartsClipOptions {
  meta: SpriteMeta;
  /** Textura del atlas del sprite por nombre (`p3`, `p79m`, `f12`...). */
  texture(name: string): Texture | undefined;
  /** Color `0xRRGGBB` de una zona, o `null` (textura original sin tinte). Sin función, `null`. */
  zoneColor?(zone: Zone, source: ZoneSource): number | null;
  holes?: PartsClipHoles;
  /** Semilla de las condiciones `random` (README §15.4: id del actor `>>> 0`). */
  seed?: number;
  warn?(message: string): void;
}

export interface PlayOptions {
  /** `false`: frame 0 sin eventos (capturas). Por defecto `true`. */
  animate?: boolean;
  /** Bucle forzado (sprint 14). */
  loop?: boolean;
  /** Animación anterior (base en minúsculas) para los átomos `lastAnim`. */
  lastAnim?: string | null;
  /**
   * Raíz parada en este frame (0-based, acotado a la línea) mientras las subs siguen con su
   * cabeza (`gotoAndStop` de Flash no para los clips hijos): `GDF` sobre un objeto compuesto
   * `anim_loop` sin hijo (T10, README §15.14). Sin eventos de la raíz.
   */
  rootFrame?: number;
}

export interface ClipTick {
  events: readonly AnimOutEvent[];
  switchTo: { anim: string; atMs: number } | null;
}

export interface ClipAnchor {
  /** Posición del anclaje en coordenadas de `root` (px de Flash). */
  x: number;
  y: number;
  /** Rotación (radianes) y escala locales del anclaje (`ml`, `Sprite.as:671-689`). */
  rotation: number;
  scaleX: number;
  scaleY: number;
}

const NO_TICK: ClipTick = { events: [], switchTo: null };

/** Modos de mezcla de Flash (`PlaceObject3.blendMode`) con equivalente directo en Pixi. */
const BLEND: Readonly<Record<number, BLEND_MODES>> = {
  2: "normal", // layer: agrupa; sin efecto propio en una pieza
  3: "multiply",
  4: "screen",
  5: "max", // lighten
  6: "min", // darken
  8: "add",
  12: "erase",
};

type Rgba = readonly [number, number, number, number];
interface Cx {
  mul: Rgba;
  add: Rgba;
}

/** `cx` de Flash concatenadas, la interior primero: `mul = mulExt * mulInt`, `add = mulExt * addInt + addExt`. */
export function concatCx(ext: Cx | null, int: Cx | null): Cx | null {
  if (ext === null) return int;
  if (int === null) return ext;
  return {
    mul: [
      ext.mul[0] * int.mul[0],
      ext.mul[1] * int.mul[1],
      ext.mul[2] * int.mul[2],
      ext.mul[3] * int.mul[3],
    ],
    add: [
      ext.mul[0] * int.add[0] + ext.add[0],
      ext.mul[1] * int.add[1] + ext.add[1],
      ext.mul[2] * int.add[2] + ext.add[2],
      ext.mul[3] * int.add[3] + ext.add[3],
    ],
  };
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Tinte, alfa y suma RGB de una pieza: base (color de zona o blanco) por el multiplicador; la
 * suma de alfa se pliega en el multiplicador, `alpha = clamp(mulA + addA / 255)` (pregunta 13-7).
 */
export function pieceColor(
  base: number | null,
  cx: Cx | null,
): { tint: number; alpha: number; add: Rgba | null } {
  const br = base === null ? 1 : ((base >> 16) & 0xff) / 255;
  const bg = base === null ? 1 : ((base >> 8) & 0xff) / 255;
  const bb = base === null ? 1 : (base & 0xff) / 255;
  if (cx === null) {
    return { tint: base ?? 0xffffff, alpha: 1, add: null };
  }
  const r = Math.round(clamp01(br * cx.mul[0]) * 255);
  const g = Math.round(clamp01(bg * cx.mul[1]) * 255);
  const b = Math.round(clamp01(bb * cx.mul[2]) * 255);
  const hasAdd = cx.add[0] !== 0 || cx.add[1] !== 0 || cx.add[2] !== 0;
  return {
    tint: (r << 16) | (g << 8) | b,
    alpha: clamp01(cx.mul[3] + cx.add[3] / 255),
    add: hasAdd ? cx.add : null,
  };
}

function cxOf(meta: PartsSpriteMeta, index: number | undefined): Cx | null {
  if (index === undefined) return null;
  const cx: ColorTransform | undefined = meta.cxs[index];
  return cx === undefined ? null : cx;
}

/** Componentes numéricas de una ruta `d` (`"12.4"` -> `[12, 4]`). */
function pathOf(d: string): number[] {
  return d.split(".").map(Number);
}

interface ZoneRef {
  zone: Zone;
  source: ZoneSource;
}

/** Sprite de pieza con lo último que se le aplicó (para no rehacer matrices ni colores). */
class PieceSprite extends CxSprite {
  place = -1;
  colorKey = "";
}

interface MaskGroup {
  container: Container;
  prefix: number[];
  from: number;
  to: number;
}

const scratch = new Matrix();

function applyMatrix(
  node: Container,
  m: readonly number[],
  res: number,
  mirrorTx = false,
): void {
  scratch.set(
    (m[0] ?? 1) / res,
    (m[1] ?? 0) / res,
    (m[2] ?? 0) / res,
    (m[3] ?? 1) / res,
    mirrorTx ? -(m[4] ?? 0) : (m[4] ?? 0),
    m[5] ?? 0,
  );
  node.setFromMatrix(scratch);
}

/** Instancia viva de una línea de tiempo (la animación o una sub) con su cabeza lectora. */
class TimelineNode {
  readonly container = new Container();
  player: AnimPlayer | null = null;
  /** Frame fijo: `animate: false` o sub `hide` controlada por un hueco. */
  fixed: number | null = null;
  frame = 0;
  private pose = -1;
  private dirty = true;
  /** Piezas libres para reutilizar, en el orden en que se soltaron. */
  private freeSprites: PieceSprite[] = [];
  private usedSprites: PieceSprite[] = [];
  private freeGroups: Container[] = [];
  private usedGroups: Container[] = [];
  private readonly holes = new Map<string, Container>();
  readonly subs = new Map<string, TimelineNode>();
  /** Colocaciones de la pose dibujada (para anclajes). */
  places: PoseIndices = [];

  constructor(
    readonly clip: PartsClip,
    readonly timeline: PartsTimeline | BakedAnim,
    public parentCx: Cx | null,
    public zoneOverride: ZoneRef | null,
  ) {}

  /** Color heredado de la colocación de la sub (cambia si el padre cambia de pose). */
  inherit(cx: Cx | null, zone: ZoneRef | null): void {
    if (sameCx(this.parentCx, cx) && sameZone(this.zoneOverride, zone)) return;
    this.parentCx = cx;
    this.zoneOverride = zone;
    this.clip.colorEpoch++;
    this.markDirty();
  }

  markDirty(): void {
    this.dirty = true;
    for (const sub of this.subs.values()) sub.markDirty();
  }

  start(tMs: number, opts: PlayOptions, name: string): AnimOutEvent[] {
    if (opts.rootFrame !== undefined) {
      this.player = null;
      this.fixed = Math.max(0, Math.trunc(opts.rootFrame));
      this.frame = Math.min(this.fixed, Math.max(0, this.timeline.frames - 1));
      return [];
    }
    if (opts.animate === false) {
      this.player = null;
      this.fixed = this.fixed ?? 0;
      this.frame = this.fixed;
      return [];
    }
    this.player = new AnimPlayer(this.clip.seed, this.clip.warnFn);
    const r = this.player.start(this.timeline, name, tMs, {
      ...(opts.loop === undefined ? {} : { loop: opts.loop }),
      lastAnim: opts.lastAnim ?? null,
    });
    this.frame = r.frame;
    if (r.switchTo !== null) this.clip.requestSwitch(r.switchTo);
    return [...r.events];
  }

  /** Avanza la cabeza (y la de cada sub) hasta `tMs`, redibuja y junta los eventos en `out`. */
  update(tMs: number, out: AnimOutEvent[]): void {
    if (this.fixed !== null) {
      this.frame = Math.min(this.fixed, Math.max(0, this.timeline.frames - 1));
    } else if (this.player !== null) {
      const r = this.player.advance(tMs);
      this.frame = r.frame;
      for (const e of r.events) out.push(e);
      if (r.switchTo !== null) this.clip.requestSwitch(r.switchTo);
    }
    this.draw(tMs);
    for (const sub of this.subs.values()) sub.update(tMs, out);
  }

  private draw(tMs: number): void {
    const meta = this.clip.meta;
    if (meta.mode === "baked") {
      this.drawBaked();
      return;
    }
    const tl = this.timeline as PartsTimeline;
    const pose = tl.track[this.frame] ?? tl.track[0] ?? -1;
    if (pose === this.pose && !this.dirty) return;
    this.pose = pose;
    this.dirty = false;
    this.places = meta.poses.get(pose) ?? [];
    this.layout(meta, tMs);
  }

  private drawBaked(): void {
    const tl = this.timeline as BakedAnim;
    const frame = tl.bakedFrames[this.frame];
    if (frame === undefined) return;
    if (this.frame === this.pose && !this.dirty) return;
    this.pose = this.frame;
    this.dirty = false;
    let sprite = this.usedSprites[0];
    if (sprite === undefined) {
      sprite = new PieceSprite();
      this.usedSprites.push(sprite);
      this.container.addChild(sprite);
    }
    setTexture(sprite, this.clip.texture(frame.tex));
  }

  /** Reparte las colocaciones de la pose en piezas, huecos, subs y máscaras. */
  private layout(meta: PartsSpriteMeta, tMs: number): void {
    // Suelta lo de la pose anterior (sin destruir). El contenedor no se vacía aquí: al final solo se
    // cambian sus hijos si la pose nueva no deja los mismos en el mismo orden (sprint 56). Quitar y
    // poner hijos hace que Pixi rehaga las instrucciones de toda la escena, y una animación suele
    // mover las mismas piezas de una pose a otra.
    const direct: Container[] = [];
    this.freeSprites = this.usedSprites.concat(this.freeSprites);
    this.usedSprites = [];
    for (const g of this.usedGroups) {
      const mask = g.mask;
      g.mask = null;
      if (mask instanceof Container) {
        // Vuelve a ser una pieza normal si la pose siguiente la reutiliza.
        mask.includeInBuild = true;
        mask.measurable = true;
      }
      g.removeChildren();
    }
    this.freeGroups = this.usedGroups.concat(this.freeGroups);
    this.usedGroups = [];

    const alive = new Set<string>();
    const masks: MaskGroup[] = [];
    const mirrored = this.clip.mirrored;
    const holes = this.clip.holes;
    // Huecos de la pose por prefijo de ruta: las subs `hide` hermanas se fijan en 0 o 1.
    const hideFrames = new Map<string, number>();
    for (const pi of this.places) {
      const place = meta.places.get(pi);
      if (place === undefined || "sub" in place) continue;
      const def = meta.parts[place.part];
      if (def === undefined || !("accessorySlot" in def)) continue;
      if (def.hide === undefined) continue;
      const prefix = place.d.slice(0, Math.max(0, place.d.lastIndexOf(".")));
      hideFrames.set(
        `${prefix}|${def.hide}`,
        holes?.filled(def) === true ? 1 : 0,
      );
    }

    for (const pi of this.places) {
      const place = meta.places.get(pi);
      if (place === undefined) continue;
      const path = pathOf(place.d);
      // Destino: el grupo de máscara más interior que cubre esta ruta, o el contenedor.
      let target = this.container;
      for (let k = masks.length - 1; k >= 0; k--) {
        const g = masks[k];
        if (g !== undefined && covers(g, path)) {
          target = g.container;
          break;
        }
      }
      let node: Container | null;
      if ("sub" in place) {
        node = this.placeSub(meta, place, tMs, alive, hideFrames);
      } else {
        const def = meta.parts[place.part];
        node = this.placePiece(meta, place, pi, def, mirrored);
      }
      if (node === null) continue;
      if (place.blend !== undefined && place.blend > 1) {
        const mode = BLEND[place.blend];
        if (mode === undefined) {
          this.clip.warnOnce(
            `blend:${place.blend}`,
            `sprites: modo de mezcla ${place.blend} sin equivalente; se dibuja normal`,
          );
        } else {
          node.blendMode = mode;
        }
      }
      if (place.clip !== undefined) {
        // Máscara de Flash: no se pinta y recorta a las hermanas de (propia, clip].
        const group = this.takeGroup();
        group.addChild(node);
        group.mask = node;
        if (target === this.container) direct.push(group);
        else target.addChild(group);
        masks.push({
          container: group,
          prefix: path.slice(0, -1),
          from: path[path.length - 1] ?? 0,
          to: place.clip,
        });
        continue;
      }
      if (target === this.container) direct.push(node);
      else target.addChild(node);
    }
    const children = this.container.children;
    if (
      children.length !== direct.length ||
      direct.some((node, i) => children[i] !== node)
    ) {
      this.container.removeChildren();
      if (direct.length > 0) this.container.addChild(...direct);
    }

    // Subs que ya no están en la pose: fuera.
    for (const [key, sub] of this.subs) {
      if (alive.has(key)) continue;
      sub.destroy();
      this.subs.delete(key);
    }
  }

  private takeGroup(): Container {
    const g = this.freeGroups.shift() ?? new Container();
    this.usedGroups.push(g);
    return g;
  }

  private placeSub(
    meta: PartsSpriteMeta,
    place: SubPlace,
    tMs: number,
    alive: Set<string>,
    hideFrames: Map<string, number>,
  ): Container | null {
    const key = `${place.d}|${place.sub}|${place.i}`;
    const tl = meta.subs[place.sub];
    if (tl === undefined) return null;
    alive.add(key);
    const cx = concatCx(this.parentCx, cxOf(meta, place.cx));
    const zone: ZoneRef | null =
      this.zoneOverride ??
      (place.zone !== undefined
        ? { zone: place.zone, source: place.zoneSource ?? "self" }
        : null);
    let sub = this.subs.get(key);
    // Misma instancia: sigue su cabeza; solo se actualiza el color heredado.
    sub?.inherit(cx, zone);
    const prefix = place.d.slice(0, Math.max(0, place.d.lastIndexOf(".")));
    const hide =
      place.name === undefined
        ? undefined
        : hideFrames.get(`${prefix}|${place.name}`);
    if (sub === undefined) {
      sub = new TimelineNode(this.clip, tl, cx, zone);
      if (hide !== undefined) sub.fixed = hide;
      if (this.clip.animating && hide === undefined) {
        const events = sub.start(tMs, { animate: true }, place.sub);
        // Eventos del frame 0 de una sub recién creada: van con los del tick.
        this.clip.pending.push(...events);
      } else {
        sub.fixed ??= 0;
      }
      // La actualiza (y la dibuja) el bucle de subs del padre, tras esta pose.
      this.subs.set(key, sub);
    } else if (hide !== undefined) {
      sub.fixed = hide;
    }
    applyMatrix(sub.container, matrixAt(meta, place.m), 1);
    return sub.container;
  }

  private placePiece(
    meta: PartsSpriteMeta,
    place: Exclude<Place, SubPlace>,
    pi: number,
    def: PartDef | undefined,
    mirrored: boolean,
  ): Container | null {
    if (def === undefined) return null;
    if ("accessorySlot" in def) {
      let slot = this.holes.get(place.d);
      if (slot === undefined) {
        slot = new Container({ label: `hole:${place.part}` });
        this.holes.set(place.d, slot);
        this.clip.fillHole(def, slot);
      }
      const useFix = def.fix === true && mirrored && place.mf !== undefined;
      applyMatrix(
        slot,
        matrixAt(meta, useFix ? (place.mf ?? place.m) : place.m),
        1,
      );
      return slot;
    }
    if (!("tex" in def)) return null; // anclajes: sin dibujo
    const sprite = this.freeSprites.shift() ?? new PieceSprite();
    this.usedSprites.push(sprite);
    const zone: ZoneRef | null =
      this.zoneOverride ??
      ("zone" in def ? { zone: def.zone, source: def.zoneSource } : null);
    const color =
      zone === null ? null : this.clip.colorOf(zone.zone, zone.source);
    const texName = color !== null && "mask" in def ? def.mask : def.tex;
    const cx = concatCx(this.parentCx, cxOf(meta, place.cx));
    const colorKey = `${texName}|${color}|${place.cx ?? -1}|${this.clip.colorEpoch}`;
    if (sprite.place !== pi) {
      sprite.place = pi;
      applyMatrix(sprite, matrixAt(meta, place.m), def.res ?? 1);
      sprite.blendMode = "normal";
    }
    if (sprite.colorKey !== colorKey || !sprite.visible) {
      sprite.colorKey = colorKey;
      setTexture(sprite, this.clip.texture(texName));
      const c = pieceColor(color, cx);
      sprite.tint = c.tint;
      sprite.alpha = c.alpha;
      // Suma RGB en el mismo lote (`CxBatcher`), sin filtros.
      if (c.add === null) sprite.setColorOffset(0, 0, 0);
      else {
        sprite.setColorOffset(c.add[0] / 255, c.add[1] / 255, c.add[2] / 255);
      }
    }
    return sprite;
  }

  /** Vuelve a llenar los huecos (accesorio cargado o cambiado). */
  refillHoles(meta: PartsSpriteMeta): void {
    for (const [d, slot] of this.holes) {
      const def = this.findHoleDef(meta, d);
      if (def === undefined) continue;
      for (const child of slot.removeChildren()) child.destroy();
      this.clip.fillHole(def, slot);
    }
    for (const sub of this.subs.values()) sub.refillHoles(meta);
  }

  private findHoleDef(meta: PartsSpriteMeta, d: string): HoleDef | undefined {
    for (const pi of this.places) {
      const p = meta.places.get(pi);
      if (p === undefined || p.d !== d || "sub" in p) continue;
      const def = meta.parts[p.part];
      if (def !== undefined && "accessorySlot" in def) return def;
    }
    return undefined;
  }

  /** Anclaje de esta pose (o de una sub), compuesto hasta el contenedor de este nodo. */
  findAnchor(
    meta: PartsSpriteMeta,
    want: "chevauchor" | "carried",
  ): { m: number[]; ml: readonly number[] } | null {
    for (const pi of this.places) {
      const p = meta.places.get(pi);
      if (p === undefined) continue;
      if ("sub" in p) {
        const sub = this.subs.get(`${p.d}|${p.sub}|${p.i}`);
        const inner = sub?.findAnchor(meta, want) ?? null;
        if (inner === null) continue;
        return { m: compose(matrixAt(meta, p.m), inner.m), ml: inner.ml };
      }
      const def = meta.parts[p.part];
      if (def === undefined || !(want in def)) continue;
      const m = [...matrixAt(meta, p.m)];
      const ml = p.ml === undefined ? m : matrixAt(meta, p.ml);
      return { m, ml };
    }
    return null;
  }

  destroy(): void {
    for (const sub of this.subs.values()) sub.destroy();
    this.subs.clear();
    // Lo que no cuelga del contenedor (piezas y grupos libres) se destruye aparte.
    for (const s of this.freeSprites) if (s.parent === null) s.destroy();
    for (const g of this.freeGroups) if (g.parent === null) g.destroy();
    for (const h of this.holes.values()) {
      if (h.parent === null) h.destroy({ children: true });
    }
    this.container.destroy({ children: true });
  }
}

function covers(g: MaskGroup, path: readonly number[]): boolean {
  if (path.length <= g.prefix.length) return false;
  for (let i = 0; i < g.prefix.length; i++) {
    if (path[i] !== g.prefix[i]) return false;
  }
  const depth = path[g.prefix.length] ?? 0;
  return depth > g.from && depth <= g.to;
}

function sameCx(a: Cx | null, b: Cx | null): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  for (let i = 0; i < 4; i++) {
    if (a.mul[i] !== b.mul[i] || a.add[i] !== b.add[i]) return false;
  }
  return true;
}

function sameZone(a: ZoneRef | null, b: ZoneRef | null): boolean {
  return a === b || (a?.zone === b?.zone && a?.source === b?.source);
}

/** `a * b` en la convención de Pixi (`[a, b, c, d, tx, ty]`): primero `b`, luego `a`. */
function compose(a: readonly number[], b: readonly number[]): number[] {
  const [a0 = 1, a1 = 0, a2 = 0, a3 = 1, a4 = 0, a5 = 0] = a;
  const [b0 = 1, b1 = 0, b2 = 0, b3 = 1, b4 = 0, b5 = 0] = b;
  return [
    a0 * b0 + a2 * b1,
    a1 * b0 + a3 * b1,
    a0 * b2 + a2 * b3,
    a1 * b2 + a3 * b3,
    a0 * b4 + a2 * b5 + a4,
    a1 * b4 + a3 * b5 + a5,
  ];
}

/** Cambia la textura y copia su ancla (README §5); una textura ausente o vacía oculta la pieza. */
function setTexture(sprite: Sprite, texture: Texture | undefined): void {
  if (texture === undefined) {
    sprite.visible = false;
    return;
  }
  sprite.texture = texture;
  const a = texture.defaultAnchor;
  sprite.anchor.set(
    a !== undefined && Number.isFinite(a.x) ? a.x : 0,
    a !== undefined && Number.isFinite(a.y) ? a.y : 0,
  );
  sprite.visible = texture.orig.width > 0 && texture.orig.height > 0;
}

function toClipAnchor(found: {
  m: readonly number[];
  ml: readonly number[];
}): ClipAnchor {
  const [a = 1, b = 0, c = 0, d = 1] = found.ml;
  return {
    x: found.m[4] ?? 0,
    y: found.m[5] ?? 0,
    rotation: Math.atan2(b, a),
    scaleX: Math.hypot(a, b),
    scaleY: Math.hypot(c, d) * (a * d - b * c < 0 ? -1 : 1),
  };
}

/**
 * Anclaje de una animación en un frame, sin reproducirla (las subs, en su frame 0). Sirve de
 * reserva cuando la capa `_Back`/`_Front` dibujada no publica el anclaje: en el sprint 08, los
 * `static*_Front` de las monturas salen vacíos (la raíz del export es el anclaje y el colapso de
 * envoltorios lo pierde), pero el `static<suf>` sin capa lo lleva (`7002.swf`).
 */
export function anchorAt(
  meta: SpriteMeta,
  key: string,
  frame: number,
  kind: "rider" | "carried" = "rider",
): ClipAnchor | null {
  if (meta.mode !== "parts") return null;
  const want = kind === "rider" ? "chevauchor" : "carried";
  const visit = (
    tl: PartsTimeline,
    f: number,
    depth: number,
  ): { m: number[]; ml: readonly number[] } | null => {
    const pose = meta.poses.get(
      tl.track[Math.min(f, tl.track.length - 1)] ?? -1,
    );
    for (const pi of pose ?? []) {
      const p = meta.places.get(pi);
      if (p === undefined) continue;
      if ("sub" in p) {
        const sub = meta.subs[p.sub];
        if (sub === undefined || depth > 8) continue;
        const inner = visit(sub, 0, depth + 1);
        if (inner !== null) {
          return { m: compose(matrixAt(meta, p.m), inner.m), ml: inner.ml };
        }
        continue;
      }
      const def = meta.parts[p.part];
      if (def === undefined || !(want in def)) continue;
      const m = [...matrixAt(meta, p.m)];
      return { m, ml: p.ml === undefined ? m : matrixAt(meta, p.ml) };
    }
    return null;
  };
  const tl = meta.anims[key];
  if (tl === undefined) return null;
  const found = visit(tl, frame, 0);
  return found === null ? null : toClipAnchor(found);
}

export class PartsClip {
  readonly root = new Container({ label: "partsClip" });
  readonly meta: SpriteMeta;
  readonly seed: number;
  readonly holes: PartsClipHoles | undefined;
  readonly warnFn: ((message: string) => void) | undefined;
  mirrored = false;
  animating = true;
  /** Sube al cambiar los colores (invalida la caché de color de las piezas). */
  colorEpoch = 0;
  /** Eventos de subs creadas durante el dibujo (se entregan con los del tick). */
  pending: AnimOutEvent[] = [];
  private readonly options: PartsClipOptions;
  private node: TimelineNode | null = null;
  private key: string | null = null;
  private switchRequest: { anim: string; atMs: number } | null = null;
  private readonly warned = new Set<string>();
  private destroyed = false;

  constructor(options: PartsClipOptions) {
    this.options = options;
    this.meta = options.meta;
    this.seed = (options.seed ?? 1) >>> 0;
    this.holes = options.holes;
    this.warnFn = options.warn;
  }

  /** Clave de `meta.anims` que se está dibujando, o `null`. */
  get anim(): string | null {
    return this.key;
  }

  /** Frame dibujado de la animación (raíz). */
  get frame(): number {
    return this.node?.frame ?? 0;
  }

  texture(name: string): Texture | undefined {
    return this.options.texture(name);
  }

  colorOf(zone: Zone, source: ZoneSource): number | null {
    return this.options.zoneColor?.(zone, source) ?? null;
  }

  fillHole(def: HoleDef, slot: Container): void {
    this.holes?.fill(def, slot);
  }

  requestSwitch(s: { anim: string; atMs: number }): void {
    this.switchRequest ??= s;
  }

  warnOnce(key: string, message: string): void {
    if (this.warned.has(key)) return;
    this.warned.add(key);
    this.warnFn?.(message);
  }

  play(key: string, tMs: number, opts: PlayOptions = {}): ClipTick {
    if (this.destroyed) return NO_TICK;
    const tl = this.meta.anims[key];
    this.node?.destroy();
    this.node = null;
    this.key = null;
    this.switchRequest = null;
    if (tl === undefined) return NO_TICK;
    this.key = key;
    this.animating = opts.animate !== false;
    const node = new TimelineNode(this, tl, null, null);
    this.node = node;
    this.root.addChild(node.container);
    const events = node.start(tMs, opts, key.toLowerCase());
    this.pending = [];
    node.update(tMs, events);
    events.push(...this.pending);
    this.pending = [];
    return { events, switchTo: this.switchRequest };
  }

  tick(tMs: number): ClipTick {
    const node = this.node;
    if (node === null || this.destroyed) return NO_TICK;
    const events: AnimOutEvent[] = [];
    this.pending = [];
    node.update(tMs, events);
    if (this.pending.length > 0) events.push(...this.pending);
    this.pending = [];
    return events.length === 0 && this.switchRequest === null
      ? NO_TICK
      : { events, switchTo: this.switchRequest };
  }

  setMirrored(on: boolean): void {
    if (this.mirrored === on) return;
    this.mirrored = on;
    this.node?.markDirty();
  }

  /** Colores, texturas y huecos de nuevo: se redibuja en el siguiente `tick`. */
  refresh(): void {
    this.colorEpoch++;
    const node = this.node;
    if (node === null) return;
    if (this.meta.mode === "parts") node.refillHoles(this.meta);
    node.markDirty();
  }

  bounds(): Bounds | null {
    if (this.key === null) return null;
    return this.meta.anims[this.key]?.boundsPx ?? null;
  }

  anchor(kind: "rider" | "carried"): ClipAnchor | null {
    const node = this.node;
    if (node === null || this.meta.mode !== "parts") return null;
    const found = node.findAnchor(
      this.meta,
      kind === "rider" ? "chevauchor" : "carried",
    );
    return found === null ? null : toClipAnchor(found);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.node?.destroy();
    this.node = null;
    this.root.destroy({ children: true });
  }
}
