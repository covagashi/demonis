/**
 * Efectos de hechizo en el mundo (sprint 18, T4; tabla «Efectos de hechizo por displayType» del
 * sprint, VERIFICADO A §6.2 `ank/battlefield/VisualEffectHandler.as:26-232`).
 *
 * - Con `program` (procedurales y `needsProgram`): `effects-vm`, un `step()` por frame a 60 fps,
 *   con los ganchos del anfitrión fijados antes del primer paso. Cada `VisibleClip` es la textura
 *   `p<piece>` del atlas del efecto con su matriz y la regla de `cx` de las piezas (la suma de alfa
 *   se pliega en el multiplicador, `pieceColor`). Las hojas de máscara no se pintan.
 * - Sin programa: los frames horneados de `root`, `move`, `shoot` y `duplicate`, con el mismo
 *   movimiento por `displayType` (parábola, copias en línea) hecho aquí.
 * - Sin asset: efecto genérico (destello radial de 300 ms en la celda objetivo) que desbloquea a
 *   los `FX_TIMINGS.missingAssetMs`; se avisa una vez por gfx.
 *
 * Este es el único sitio que convierte el `SpellFxProgram` opaco de `assets-runtime` en el
 * `EffectProgram` de `effects-vm` (`docs/fight-ui.md` §10, T4).
 */

import type {
  SpellFxBakedSymbol,
  SpellFxLibrary,
  SpellFxMeta,
  SpellFxProgram,
  SpellFxSymbolName,
} from "@dc/assets-runtime";
import {
  createEffect,
  type Effect,
  type EffectInputs,
  type EffectProgram,
  type HostApi,
  type VisibleClip,
} from "@dc/effects-vm";
import {
  type Container,
  Graphics,
  Matrix,
  Container as PixiContainer,
  type Texture,
} from "pixi.js";

import { CxSprite } from "../sprite/cxBatcher";
import { pieceColor } from "../sprite/PartsClip";
import type { FxCommand } from "../types";
import { FX_TIMINGS } from "./constants";

export type SpellCommand = Extract<FxCommand, { kind: "spell" | "visual" }>;

/** Frames por segundo de los efectos (C6). */
export const FX_FPS = 60;
/** Duración del destello del efecto genérico. */
export const GENERIC_FLASH_MS = 300;
/** Radio final del destello genérico (px de Flash). */
export const GENERIC_RADIUS = 30;
/** Pasos que se recuperan como mucho en un tick (pestaña en segundo plano, depurador). */
const MAX_CATCH_UP = 30;
/** `y - 10` del proyectil de 30 y 31 (`VisualEffectHandler.as`). */
export const PROJECTILE_LIFT = 10;
/** Separación entre copias de 40 y 41: `20 / 3` px (`TRIPLEFRAMERATE`). */
export const DUPLICATE_STEP = 20 / 3;

const DEG = 180 / Math.PI;

export interface Point {
  x: number;
  y: number;
}

/** Lo que el reproductor necesita de la escena. */
export interface FxStage {
  /** Contenedor de los efectos (`object2`, ordenado por `zIndex`). */
  layer: Container;
  /** Posición de dibujo de la vista de un actor, si existe. */
  actorPos(id: number): Point | null;
  /** Posición de dibujo de una celda (centro del rombo con su altura). */
  cellPos(cell: number): Point | null;
}

export interface FxCallbacks {
  /** Impacto (`end`): desbloquea el secuenciador. Se llama una sola vez. */
  onEnd(): void;
  onSound?(soundId: string): void;
}

/** Estado de un efecto lanzado. */
export interface FxPlayback {
  /** `null` mientras se carga; después, el camino elegido. */
  readonly path: "program" | "baked" | "generic" | "none" | null;
  readonly ended: boolean;
  /** Terminado y quitado de la escena. */
  readonly done: boolean;
  /** Frames dados (`step()`), desde 0. */
  readonly steps: number;
  cancel(): void;
}

// ---------------------------------------------------------------------------
// Movimiento por displayType (puro, probado sin GPU)
// ---------------------------------------------------------------------------

export interface ProjectileSample {
  x: number;
  y: number;
  /** Grados. */
  rot: number;
  arrived: boolean;
}

/**
 * Parábola del proyectil de 30 y 31 (`VisualEffectHandler.as`, `onEnterFrame`): g = 9,81, ángulo de
 * salida `(atan2(dy, |dx|) + π/2) * factor - π/2` con factor 0,5 (30) o 0,9 (31), velocidad del
 * tiempo 0,675 o 0,5 dividida por 3 (`TRIPLEFRAMERATE`). Coordenadas locales del clip raíz, que va
 * en espejo si `dx <= 0` (y también en vertical si `dx == 0` y `dy < 0`).
 */
export class ProjectilePath {
  readonly mirrorX: boolean;
  readonly mirrorY: boolean;
  /** Ángulo de salida (radianes). */
  readonly start: number;
  readonly xDest: number;
  readonly yDest: number;
  readonly speed: number;
  private readonly vx: number;
  private readonly vy: number;
  private time = 0;
  private flying = true;

  static readonly G = 9.81;

  constructor(dx: number, dy: number, displayType: number) {
    const factor = displayType === 31 ? 0.9 : 0.5;
    this.speed = (displayType === 31 ? 0.5 : 0.675) / 3;
    const half = Math.PI / 2;
    this.start = (Math.atan2(dy, Math.abs(dx)) + half) * factor - half;
    this.xDest = Math.abs(dx);
    const halfg = ProjectilePath.G / 2;
    const denom = Math.abs(dy - Math.tan(this.start) * this.xDest);
    this.vx =
      denom === 0 ? 0 : Math.sqrt(Math.abs((halfg * this.xDest ** 2) / denom));
    this.vy = Math.tan(this.start) * this.vx;
    this.mirrorX = dx <= 0;
    this.mirrorY = dx === 0 && dy < 0;
    this.yDest = this.mirrorY ? -dy : dy;
  }

  get arrived(): boolean {
    return !this.flying;
  }

  /** Un frame: la posición del proyectil o, al llegar, la del impacto. */
  next(): ProjectileSample {
    const g = ProjectilePath.G;
    const t = this.time;
    const vyi = this.vy + g * t;
    const x = t * this.vx;
    const y = (g / 2) * t ** 2 + this.vy * t;
    this.time += this.speed;
    const rot = this.vx === 0 ? 90 : Math.atan(vyi / this.vx) * DEG;
    const reached =
      (Math.abs(y) >= Math.abs(this.yDest) && x >= this.xDest) ||
      x > this.xDest ||
      this.vx === 0;
    if (!this.flying || reached) {
      this.flying = false;
      return { x: this.xDest, y: this.yDest, rot, arrived: true };
    }
    return { x, y, rot, arrived: false };
  }
}

export type DuplicateAction =
  | { kind: "wait" }
  | { kind: "copy"; index: number; x: number; y: number }
  | { kind: "end" };

/** Copias en línea recta de 40 y 41: una cada `20/3` px, una cada 3 frames. */
export class DuplicateLine {
  private readonly full: number;
  private readonly interval: number;
  private readonly rot: number;
  private dist = 0;
  private index = 1;
  private wait = 0;
  private going = true;

  constructor(dx: number, dy: number) {
    this.full = Math.hypot(dx, dy);
    this.interval =
      this.full / Math.max(1, Math.floor(this.full / DUPLICATE_STEP));
    this.rot = Math.atan2(dy, dx);
  }

  next(): DuplicateAction {
    if (!this.going) return { kind: "wait" };
    this.dist += this.interval;
    if (this.wait > 0) {
      this.wait -= 1;
      return { kind: "wait" };
    }
    this.wait = 2;
    if (this.dist > this.full) {
      this.going = false;
      return { kind: "end" };
    }
    const index = this.index++;
    return {
      kind: "copy",
      index,
      x: this.dist * Math.cos(this.rot),
      y: this.dist * Math.sin(this.rot),
    };
  }
}

/** Ángulo en grados de `from` a `to` (`atan2`). */
export function fxAngle(from: Point, to: Point): number {
  return Math.atan2(to.y - from.y, to.x - from.x) * DEG;
}

/** `program.json` opaco a `EffectProgram` (único sitio, `docs/fight-ui.md` §10). */
export function toEffectProgram(program: SpellFxProgram): EffectProgram | null {
  const p = program as unknown as Partial<EffectProgram>;
  if (
    p.schema !== 1 ||
    typeof p.root !== "object" ||
    typeof p.leaves !== "object" ||
    !Array.isArray(p.blocks)
  ) {
    return null;
  }
  return program as unknown as EffectProgram;
}

/** Semilla estable por comando (capturas deterministas). */
export function fxSeed(cmd: SpellCommand): number {
  let h = 2166136261;
  const s = `${cmd.gfx}|${cmd.casterId}|${cmd.cell}|${cmd.level}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ---------------------------------------------------------------------------
// Instancias
// ---------------------------------------------------------------------------

interface Geometry {
  origin: Point;
  target: Point;
  angle: number;
}

interface StepOut {
  end: boolean;
  sounds: string[];
  done: boolean;
}

interface Instance {
  readonly path: "program" | "baked" | "generic" | "none";
  readonly root: Container;
  step(): StepOut;
  destroy(): void;
}

const scratch = new Matrix();

function setTextureAnchored(
  sprite: CxSprite,
  texture: Texture | undefined,
): void {
  if (texture === undefined) {
    sprite.visible = false;
    return;
  }
  if (sprite.texture !== texture) {
    sprite.texture = texture;
    const a = texture.defaultAnchor;
    sprite.anchor.set(
      a !== undefined && Number.isFinite(a.x) ? a.x : 0,
      a !== undefined && Number.isFinite(a.y) ? a.y : 0,
    );
  }
  sprite.visible = texture.orig.width > 0 && texture.orig.height > 0;
}

/** Pinta una hoja de `effects-vm`: textura `p<piece>`, matriz y `cx` (regla de las piezas). */
export function paintClip(
  sprite: CxSprite,
  clip: VisibleClip,
  texture: Texture | undefined,
): void {
  setTextureAnchored(sprite, texture);
  const m = clip.m;
  scratch.set(m[0], m[1], m[2], m[3], m[4], m[5]);
  sprite.setFromMatrix(scratch);
  const cx = clip.cx;
  if (cx === undefined) {
    sprite.tint = 0xffffff;
    sprite.alpha = 1;
    sprite.setColorOffset(0, 0, 0);
    return;
  }
  const c = pieceColor(null, {
    mul: [cx[0], cx[1], cx[2], cx[3]],
    add: [cx[4], cx[5], cx[6], cx[7]],
  });
  sprite.tint = c.tint;
  sprite.alpha = c.alpha;
  if (c.add === null) sprite.setColorOffset(0, 0, 0);
  else sprite.setColorOffset(c.add[0] / 255, c.add[1] / 255, c.add[2] / 255);
}

class ProgramInstance implements Instance {
  readonly path = "program" as const;
  readonly root = new PixiContainer({ label: "fx:program" });
  private readonly sprites: CxSprite[] = [];
  private readonly effect: Effect;
  private maskWarned = false;

  constructor(
    program: EffectProgram,
    private readonly gfx: string,
    private readonly library: SpellFxLibrary,
    cmd: SpellCommand,
    geo: Geometry,
    private readonly warn: (m: string) => void,
  ) {
    const dt = cmd.displayType;
    const local = dt === 11 ? geo.target : geo.origin;
    const inputs: EffectInputs = {
      level: cmd.level,
      angle: geo.angle,
      displayType: dt,
      seed: fxSeed(cmd),
    };
    if (dt === 50 || dt === 51) {
      inputs.cellFrom = { x: geo.origin.x, y: geo.origin.y };
      inputs.cellTo = { x: geo.target.x, y: geo.target.y };
    } else {
      inputs.x = local.x;
      inputs.y = local.y;
    }
    this.effect = createEffect(program, inputs);
    // Ganchos del anfitrión antes del primer `step()` (uno tardío no se ejecuta nunca).
    hostHooks(this.effect, dt, geo);
  }

  step(): StepOut {
    const r = this.effect.step();
    const out: StepOut = { end: false, sounds: [], done: r.done };
    for (const e of r.events) {
      if (e.type === "end") out.end = true;
      else if (e.type === "sound") out.sounds.push(e.id);
    }
    let n = 0;
    for (const clip of r.clips) {
      if (clip.mask !== undefined) continue;
      if (clip.masks !== undefined && !this.maskWarned) {
        this.maskWarned = true;
        this.warn(`spellFx: ${this.gfx} usa máscaras; se pinta sin recortar`);
      }
      let sprite = this.sprites[n];
      if (sprite === undefined) {
        sprite = new CxSprite();
        sprite.eventMode = "none";
        this.sprites.push(sprite);
        this.root.addChild(sprite);
      }
      paintClip(
        sprite,
        clip,
        this.library.texture({ gfx: this.gfx, tex: `p${clip.piece}` }),
      );
      n++;
    }
    for (let i = n; i < this.sprites.length; i++) {
      (this.sprites[i] as CxSprite).visible = false;
    }
    return out;
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}

/** Lo que hace `VisualEffectHandler.onLoadInit` y su `onEnterFrame` por displayType. */
function hostHooks(effect: Effect, dt: number, geo: Geometry): void {
  const dx = geo.target.x - geo.origin.x;
  const dy = geo.target.y - geo.origin.y;
  if (dt === 20 || dt === 21) {
    effect.setOnInit((api: HostApi) => {
      api.setProp("rotate", "_rotation", geo.angle);
      api.call("", "attachMovie", ["shoot", "shoot", 10]);
      api.setProp("shoot", "_x", dx);
      api.setProp("shoot", "_y", dy);
    });
  } else if (dt === 30 || dt === 31) {
    const path = new ProjectilePath(dx, dy, dt);
    effect.setOnInit((api) => {
      api.setProp("", "_y", geo.origin.y - PROJECTILE_LIFT);
      api.setProp("", "startangle", path.start);
      if (path.mirrorX) {
        if (path.mirrorY) api.setProp("", "_yscale", -100);
        api.setProp("", "_xscale", -100);
      }
      api.call("", "attachMovie", ["move", "move", 2]);
    });
    effect.setOnEnterFrame((api) => {
      if (path.arrived) return;
      const s = path.next();
      if (s.arrived) {
        api.call("", "attachMovie", ["shoot", "shoot", 2]);
        api.setProp("shoot", "_x", s.x);
        api.setProp("shoot", "_y", s.y);
        api.setProp("shoot", "_rotation", s.rot);
        api.call("", "end", []);
      } else {
        api.setProp("move", "_x", s.x);
        api.setProp("move", "_y", s.y);
        api.setProp("move", "_rotation", s.rot);
      }
    });
  } else if (dt === 40 || dt === 41) {
    const line = new DuplicateLine(dx, dy);
    let ended = false;
    effect.setOnEnterFrame((api) => {
      if (ended) return;
      const a = line.next();
      if (a.kind === "end") {
        ended = true;
        api.call("", "end", []);
        if (dt === 41) {
          api.call("", "attachMovie", ["shoot", "shoot", 10]);
          api.setProp("shoot", "_x", dx);
          api.setProp("shoot", "_y", dy);
        }
      } else if (a.kind === "copy") {
        const name = `duplicate${a.index}`;
        api.call("", "attachMovie", ["duplicate", name, a.index]);
        api.setProp(name, "_x", a.x);
        api.setProp(name, "_y", a.y);
      }
    });
  }
}

/** Un símbolo horneado en reproducción. */
class BakedClip {
  readonly sprite = new CxSprite();
  frame = -1;
  removed = false;
  /** Ha pasado por su último frame al menos una vez. */
  completed = false;

  constructor(
    readonly name: SpellFxSymbolName,
    private readonly symbol: SpellFxBakedSymbol,
    private readonly texture: (tex: string) => Texture | undefined,
  ) {
    this.sprite.eventMode = "none";
    this.sprite.visible = false;
  }

  hasEnd(): boolean {
    return this.symbol.events.some((e) => e.type === "end");
  }

  /** Un frame: avanza, dibuja y devuelve los eventos del frame al que entra. */
  step(out: StepOut): void {
    if (this.removed) return;
    const s = this.symbol;
    let next = this.frame + 1;
    if (next >= s.frames) {
      this.completed = true;
      if (s.loopFrom === null) return; // parado en el último (ya se emitió su `stop`)
      next = s.loopFrom;
    }
    this.frame = next;
    const baked = s.bakedFrames[Math.min(next, s.bakedFrames.length - 1)];
    setTextureAnchored(
      this.sprite,
      baked === undefined ? undefined : this.texture(baked.tex),
    );
    for (const e of s.events) {
      if (e.frame !== next) continue;
      if (e.type === "end") out.end = true;
      else if (e.type === "sound" && e.soundId !== undefined) {
        out.sounds.push(e.soundId);
      } else if (e.type === "remove" || e.type === "stop") {
        this.removed = true;
      }
    }
    if (next === s.frames - 1 && s.loopFrom === null) this.completed = true;
    if (this.removed) this.sprite.visible = false;
  }
}

class BakedInstance implements Instance {
  readonly path = "baked" as const;
  readonly root = new PixiContainer({ label: "fx:baked" });
  private readonly clips: BakedClip[] = [];
  private projectile: ProjectilePath | null = null;
  private line: DuplicateLine | null = null;
  /** El `end` lo da el anfitrión (30, 31, 40, 41) o algún símbolo; si no, el primer pase de `root`. */
  private readonly hostEnd: boolean;
  private readonly symbolEnd: boolean;
  private ended = false;

  constructor(
    private readonly meta: SpellFxMeta,
    private readonly library: SpellFxLibrary,
    private readonly dt: number,
    private readonly geo: Geometry,
  ) {
    const dx = geo.target.x - geo.origin.x;
    const dy = geo.target.y - geo.origin.y;
    this.hostEnd = [30, 31, 40, 41].includes(dt);
    if (dt === 11) {
      this.root.position.set(geo.target.x, geo.target.y);
    } else if (dt === 50 || dt === 51) {
      const at = meta.anchor === "cellTo" ? geo.target : geo.origin;
      this.root.position.set(at.x, at.y);
    } else {
      this.root.position.set(geo.origin.x, geo.origin.y);
    }
    if (dt === 30 || dt === 31) {
      this.root.y -= PROJECTILE_LIFT;
      this.projectile = new ProjectilePath(dx, dy, dt);
      this.root.scale.set(
        this.projectile.mirrorX ? -1 : 1,
        this.projectile.mirrorY ? -1 : 1,
      );
      this.add("move", 0, 0, 0);
    } else if (dt === 40 || dt === 41) {
      this.line = new DuplicateLine(dx, dy);
    } else {
      const root = this.add("root", 0, 0, 0);
      // 20 y 21: el horneado no separa `rotate`; se gira la raíz entera.
      if (root !== null && (dt === 20 || dt === 21)) {
        root.sprite.angle = geo.angle;
      }
      if (dt === 20 || dt === 21) this.add("shoot", dx, dy, 0);
    }
    this.symbolEnd = this.clips.some((c) => c.hasEnd());
  }

  private add(
    name: SpellFxSymbolName,
    x: number,
    y: number,
    rot: number,
  ): BakedClip | null {
    const symbol = this.meta.symbols[name];
    if (symbol === undefined || symbol.kind !== "baked") return null;
    const clip = new BakedClip(name, symbol, (tex) =>
      this.library.texture({ gfx: this.meta.gfx, tex }),
    );
    clip.sprite.position.set(x, y);
    clip.sprite.angle = rot;
    this.root.addChild(clip.sprite);
    this.clips.push(clip);
    return clip;
  }

  step(): StepOut {
    const out: StepOut = { end: false, sounds: [], done: false };
    // Movimiento del anfitrión primero (como `onEnterFrame` antes de dibujar).
    const added: BakedClip[] = [];
    if (this.projectile !== null && !this.projectile.arrived) {
      const s = this.projectile.next();
      const move = this.clips.find((c) => c.name === "move");
      if (s.arrived) {
        if (move !== undefined) {
          move.removed = true;
          move.sprite.visible = false;
        }
        const shoot = this.add("shoot", s.x, s.y, s.rot);
        if (shoot !== null) added.push(shoot);
        out.end = true;
      } else if (move !== undefined) {
        move.sprite.position.set(s.x, s.y);
        move.sprite.angle = s.rot;
      }
    }
    if (this.line !== null) {
      const a = this.line.next();
      if (a.kind === "copy") {
        const c = this.add("duplicate", a.x, a.y, 0);
        if (c !== null) added.push(c);
      } else if (a.kind === "end") {
        out.end = true;
        if (this.dt === 41) {
          const c = this.add(
            "shoot",
            this.geo.target.x - this.geo.origin.x,
            this.geo.target.y - this.geo.origin.y,
            0,
          );
          if (c !== null) added.push(c);
        }
        this.line = null;
      }
    }
    for (const clip of this.clips) clip.step(out);
    if (!this.hostEnd && !this.symbolEnd && !this.ended) {
      const root = this.clips[0];
      if (root === undefined || root.completed || root.removed) out.end = true;
    }
    if (out.end) this.ended = true;
    const moving =
      (this.projectile !== null && !this.projectile.arrived) ||
      this.line !== null;
    out.done = !moving && this.clips.every((c) => c.removed);
    return out;
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}

/** Destello radial en la celda objetivo (asset ausente). */
class GenericInstance implements Instance {
  readonly path = "generic" as const;
  readonly root = new PixiContainer({ label: "fx:generic" });
  private readonly glow = new Graphics({ label: "fx:genericFlash" });
  private steps = 0;
  private readonly flashSteps = Math.round((GENERIC_FLASH_MS * FX_FPS) / 1000);
  private readonly endSteps = Math.round(
    (FX_TIMINGS.missingAssetMs * FX_FPS) / 1000,
  );

  constructor(target: Point, color: number) {
    this.root.position.set(target.x, target.y);
    // Anillos concéntricos de alfa creciente hacia el centro (degradado radial sin shader).
    for (let i = 5; i >= 1; i--) {
      this.glow
        .ellipse(0, 0, (GENERIC_RADIUS * i) / 5, (GENERIC_RADIUS * i) / 10)
        .fill({ color, alpha: 0.2 });
    }
    this.glow.eventMode = "none";
    this.root.addChild(this.glow);
    this.pose();
  }

  private pose(): void {
    const k = Math.min(1, this.steps / this.flashSteps);
    this.glow.scale.set(0.3 + 0.7 * k);
    this.glow.alpha = 1 - k;
    this.glow.visible = k < 1;
  }

  step(): StepOut {
    this.pose();
    // El paso `i` cae a los `i * 1000 / 60` ms: el de índice `endSteps` es el de los 600 ms.
    const index = this.steps;
    this.steps += 1;
    const end = index >= this.endSteps;
    return { end, sounds: [], done: end };
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}

class NoneInstance implements Instance {
  readonly path = "none" as const;
  readonly root = new PixiContainer({ label: "fx:none" });
  step(): StepOut {
    return { end: true, sounds: [], done: true };
  }
  destroy(): void {
    this.root.destroy();
  }
}

// ---------------------------------------------------------------------------
// Reproductor
// ---------------------------------------------------------------------------

class Playback implements FxPlayback {
  path: FxPlayback["path"] = null;
  ended = false;
  done = false;
  steps = 0;
  instance: Instance | null = null;
  startedAt = 0;
  cancelled = false;

  constructor(
    readonly cmd: SpellCommand,
    readonly cb: FxCallbacks,
    private readonly owner: SpellFxPlayer,
  ) {}

  cancel(): void {
    if (this.cancelled) return;
    this.cancelled = true;
    this.owner.drop(this);
  }
}

export interface SpellFxPlayerOptions {
  library?: SpellFxLibrary;
  warn(message: string): void;
}

export class SpellFxPlayer {
  private readonly playing = new Set<Playback>();
  private readonly warnedMissing = new Set<string>();

  constructor(private readonly options: SpellFxPlayerOptions) {}

  /** Efectos vivos (cargando o en escena). */
  get count(): number {
    return this.playing.size;
  }

  /** Pasos dados por cada efecto en escena (sin los que aún cargan), en orden de lanzamiento. */
  frames(): number[] {
    return [...this.playing]
      .filter((pb) => pb.instance !== null && !Number.isNaN(pb.startedAt))
      .map((pb) => pb.steps);
  }

  /**
   * Lanza el efecto de `cmd`. El primer frame se dibuja en el primer `tick` tras cargar el asset;
   * `onEnd` llega con el `end` del camino que se reproduce (programa u horneado), con el genérico a
   * los 600 ms, o enseguida si el `displayType` no se muestra (`< 10`).
   */
  play(
    cmd: SpellCommand,
    stage: FxStage,
    nowMs: number,
    cb: FxCallbacks,
  ): FxPlayback {
    const pb = new Playback(cmd, cb, this);
    this.playing.add(pb);
    if (cmd.displayType < 10) {
      this.start(pb, new NoneInstance(), stage, nowMs);
      return pb;
    }
    const library = this.options.library;
    const begin = (meta: SpellFxMeta | null): void => {
      if (pb.cancelled) return;
      const geo = this.geometry(cmd, stage);
      if (geo === null) {
        this.start(pb, new NoneInstance(), stage, null);
        return;
      }
      let instance: Instance | null = null;
      if (meta !== null) instance = this.build(meta, cmd, geo);
      if (instance === null) {
        if (!this.warnedMissing.has(cmd.gfx)) {
          this.warnedMissing.add(cmd.gfx);
          this.options.warn(
            `spellFx: sin efecto ${cmd.gfx}; se dibuja el genérico`,
          );
        }
        instance = new GenericInstance(geo.target, 0xffffff);
      }
      this.start(pb, instance, stage, null);
    };
    if (library === undefined) begin(null);
    else void library.load(cmd.gfx).then(begin, () => begin(null));
    return pb;
  }

  private geometry(cmd: SpellCommand, stage: FxStage): Geometry | null {
    const target = stage.cellPos(cmd.cell);
    if (target === null) return null;
    const casterCell = cmd.kind === "spell" ? cmd.casterCell : cmd.cell;
    const origin =
      stage.actorPos(cmd.casterId) ?? stage.cellPos(casterCell) ?? target;
    return { origin, target, angle: fxAngle(origin, target) };
  }

  private build(
    meta: SpellFxMeta,
    cmd: SpellCommand,
    geo: Geometry,
  ): Instance | null {
    const library = this.options.library;
    if (library === undefined) return null;
    if (meta.program !== null) {
      const program = toEffectProgram(meta.program);
      if (program === null) return null;
      return new ProgramInstance(
        program,
        meta.gfx,
        library,
        cmd,
        geo,
        this.options.warn,
      );
    }
    const needed: SpellFxSymbolName =
      cmd.displayType === 30 || cmd.displayType === 31
        ? "move"
        : cmd.displayType === 40 || cmd.displayType === 41
          ? "duplicate"
          : "root";
    if (meta.symbols[needed]?.kind !== "baked") return null;
    return new BakedInstance(meta, library, cmd.displayType, geo);
  }

  /** `nowMs = null`: empieza en el siguiente `tick` (tras una carga asíncrona). */
  private start(
    pb: Playback,
    instance: Instance,
    stage: FxStage,
    nowMs: number | null,
  ): void {
    pb.instance = instance;
    pb.path = instance.path;
    pb.startedAt = nowMs ?? Number.NaN;
    const cmd = pb.cmd;
    const inFront = cmd.kind === "spell" ? cmd.inFront : true;
    const casterCell = cmd.kind === "spell" ? cmd.casterCell : cmd.cell;
    const cell = Math.max(cmd.cell, casterCell);
    instance.root.zIndex = cell * 100 + (inFront ? 99 : 29);
    instance.root.eventMode = "none";
    stage.layer.addChild(instance.root);
    if (nowMs !== null) this.advance(pb, nowMs);
  }

  tick(nowMs: number): void {
    for (const pb of [...this.playing]) {
      if (pb.instance === null) continue;
      if (Number.isNaN(pb.startedAt)) pb.startedAt = nowMs;
      this.advance(pb, nowMs);
    }
  }

  private advance(pb: Playback, nowMs: number): void {
    const instance = pb.instance;
    if (instance === null || pb.done) return;
    const due = Math.floor(((nowMs - pb.startedAt) * FX_FPS) / 1000 + 1e-6) + 1;
    let budget = MAX_CATCH_UP;
    while (pb.steps < due && budget-- > 0 && !pb.done) {
      const out = instance.step();
      pb.steps += 1;
      for (const id of out.sounds) pb.cb.onSound?.(id);
      const timedOut = (pb.steps * 1000) / FX_FPS >= FX_TIMINGS.spellMaxMs;
      if ((out.end || out.done || timedOut) && !pb.ended) {
        pb.ended = true;
        pb.cb.onEnd();
      }
      if (out.done || timedOut) {
        pb.done = true;
        this.drop(pb);
      }
    }
  }

  /** Quita un efecto de la escena (fin, cancelación o vaciado). */
  drop(pb: Playback): void {
    if (!this.playing.delete(pb)) return;
    pb.done = true;
    pb.instance?.destroy();
  }

  clear(): void {
    for (const pb of [...this.playing]) this.drop(pb);
  }
}
