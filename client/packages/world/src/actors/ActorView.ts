/**
 * Un actor dibujado (sprint 13, T6): árbol del README §15.3 (exterior con posición y espejo, `gfx`
 * con la escala del servidor; cuerpo, o `_Back`, jinete y `_Front` si va montado), accesorios en
 * los huecos (§15.5), colores por fuente y dueño propio en la `SpriteLibrary` (§15.6).
 * VERIFICADO-CLIENTE `ank/battlefield/mc/Sprite.as:176-193, 450-740`,
 * `GlobalSpriteHandler.as:51-74, 352-441`.
 */

import type {
  AccessoryMeta,
  Bounds,
  HoleDef,
  SpriteKind,
  SpriteLibrary,
  SpriteMeta,
  Zone,
  ZoneSource,
} from "@dc/assets-runtime";
import { Container } from "pixi.js";
import { CxSprite } from "../sprite/cxBatcher";
import type { ClipTick, PartsClipHoles } from "../sprite/PartsClip";
import { anchorAt, type ClipAnchor, PartsClip } from "../sprite/PartsClip";
import type { ActorLook } from "../types";
import {
  type AnimLayer,
  MIRRORED_DIRS,
  resolveSymbol,
  symbolFor,
} from "./direction";

/** Silueta de un gfx sin assets (README §15.11): Feca en gris al 50 %. */
export const PLACEHOLDER_GFX = 10;
export const PLACEHOLDER_TINT = 0x808080;
export const PLACEHOLDER_ALPHA = 0.5;

/** Lo que una vista necesita de su capa. */
export interface ActorViewContext {
  sprites: SpriteLibrary;
  animate: boolean;
  /** ms desde `mount` (el reloj único del `WorldView`). */
  now(): number;
  warn(key: string, message: string): void;
  /** Eventos `end`/`sound` (solo los actores, no los seguidores). */
  onAnimEvent?(e: {
    actorId: number;
    anim: string;
    type: "end" | "sound";
    soundId?: string;
  }): void;
}

export interface ActorViewModel {
  /** Id del actor (o del padre en un seguidor): semilla de las condiciones `random`. */
  id: number;
  look: ActorLook;
  dir: number;
  /** Animación base en minúsculas, sin dirección. */
  anim: string;
}

interface Layer {
  clip: PartsClip;
  kind: SpriteKind;
  gfx: number;
  layer: AnimLayer;
  /** Animación base en curso (cambia con los eventos `anim`). */
  anim: string;
}

export interface ActorViewOptions {
  /** `false` en seguidores y miembros (solo el actor emite `end`/`sound`). */
  emitEvents?: boolean;
  /** Carpeta del cuerpo; por defecto `sprite` (`creature` en el modo Criaturas, sprint 18). */
  bodyKind?: SpriteKind;
  /** Renombra cada animación pedida (en minúsculas); por defecto ninguna. */
  animAlias?: (anim: string) => string;
}

const ALL_DIRS = [0, 1, 2, 3, 4, 5, 6, 7];

export class ActorView {
  /** Contenedor exterior: posición, espejo y `zIndex`. */
  readonly root = new Container({ label: "actor" });
  /** Escala del servidor (campo 6). */
  readonly gfx = new Container({ label: "gfx" });
  /** Dueño de lo que esta vista retiene en la `SpriteLibrary`. */
  readonly owner: object = {};
  /** Resuelve cuando la carga inicial (metas, páginas y accesorios) terminó. */
  readonly ready: Promise<void>;
  /** `true` si se dibuja la silueta de reserva (gfx sin assets). */
  placeholder = false;

  private model: ActorViewModel;
  private readonly ctx: ActorViewContext;
  private readonly emitEvents: boolean;
  /** Carpeta del cuerpo: `sprite` o, en modo Criaturas, `creature` (sprint 18). */
  private readonly bodyKind: SpriteKind;
  /** Renombra cada animación pedida (modo Criaturas: `anim*` → `anim8`). */
  private readonly animAlias: (anim: string) => string;
  private layers: Layer[] = [];
  /** Jinete: contenedor colocado con el anclaje `c<id>` de la montura. */
  private rider: { holder: Container; layer: Layer } | null = null;
  private readonly accessories = new Map<string, AccessoryMeta | null>();
  private destroyed = false;

  constructor(
    model: ActorViewModel,
    ctx: ActorViewContext,
    options: ActorViewOptions = {},
  ) {
    this.bodyKind = options.bodyKind ?? "sprite";
    this.animAlias = options.animAlias ?? ((a) => a);
    this.model =
      options.animAlias === undefined
        ? model
        : { ...model, anim: options.animAlias(model.anim.toLowerCase()) };
    this.ctx = ctx;
    this.emitEvents = options.emitEvents ?? true;
    this.root.addChild(this.gfx);
    this.gfx.scale.set(model.look.scaleX / 100, model.look.scaleY / 100);
    this.applyFlip();
    this.ready = this.load().catch((error: unknown) => {
      ctx.warn(
        `actor-load:${model.id}`,
        `world: fallo al cargar el actor ${model.id}: ${error instanceof Error ? error.message : String(error)}`,
      );
    });
  }

  get dir(): number {
    return this.model.dir;
  }

  get look(): ActorLook {
    return this.model.look;
  }

  /** Carpeta del cuerpo (`sprite`, o `creature` en el modo Criaturas). */
  get kind(): SpriteKind {
    return this.bodyKind;
  }

  /** Animación base del cuerpo (o de la montura) en curso. */
  get anim(): string {
    return this.layers[0]?.anim ?? this.model.anim;
  }

  /** Clips vivos, de abajo arriba (cuerpo; o `_Back`, jinete y `_Front`). Para los tests. */
  get clips(): readonly PartsClip[] {
    const out = this.layers.map((l) => l.clip);
    if (this.rider !== null) out.splice(1, 0, this.rider.layer.clip);
    return out;
  }

  /** Contenedor del jinete (montado), o `null`. */
  get riderHolder(): Container | null {
    return this.rider?.holder ?? null;
  }

  // ---- Carga ----

  private async load(): Promise<void> {
    const { sprites } = this.ctx;
    const look = this.model.look;
    const mount = look.mount;
    const accessoryLoads = look.accessories.map(async (acc) => {
      if (acc === null || this.accessories.has(acc.symbol)) return;
      this.accessories.set(acc.symbol, null);
      const meta = await sprites.accessory(acc.symbol, this.owner);
      if (this.destroyed) return;
      this.accessories.set(acc.symbol, meta);
    });

    if (mount !== null) {
      const [mountMeta, riderMeta] = await Promise.all([
        sprites.load("sprite", mount.gfxId),
        sprites.load("rider", mount.riderGfxId),
      ]);
      if (this.destroyed) return;
      if (mountMeta === null) {
        await this.loadPlaceholder(mount.gfxId);
        return;
      }
      const loads: Promise<void>[] = [
        sprites.loadAnims(
          "sprite",
          mount.gfxId,
          this.animNames(["_Back", "_Front"]),
          this.owner,
        ),
        ...accessoryLoads,
      ];
      if (riderMeta !== null) {
        loads.push(
          sprites.loadAnims(
            "rider",
            mount.riderGfxId,
            this.animNames([""]),
            this.owner,
          ),
        );
      }
      await Promise.all(loads);
      if (this.destroyed) return;
      this.buildMounted(mountMeta, riderMeta);
      return;
    }

    const kind = this.bodyKind;
    const meta = await sprites.load(kind, look.gfxId);
    if (this.destroyed) return;
    if (meta === null) {
      await this.loadPlaceholder(look.gfxId);
      return;
    }
    await Promise.all([
      sprites.loadAnims(kind, look.gfxId, this.animNames([""]), this.owner),
      ...accessoryLoads,
    ]);
    if (this.destroyed) return;
    this.layers = [this.makeLayer(meta, kind, look.gfxId, "")];
    this.gfx.addChild(this.layers[0]?.clip.root ?? new Container());
    this.startAll();
  }

  /** `static` y la animación pedida en todas las direcciones. */
  private animNames(layers: readonly AnimLayer[]): string[] {
    const names = new Set<string>();
    for (const layer of layers) {
      // Todas las direcciones: un `eD` no espera a subir páginas.
      for (const d of ALL_DIRS) {
        names.add(symbolFor("static", d, true, layer).symbol);
        names.add(symbolFor(this.model.anim, d, true, layer).symbol);
      }
    }
    return [...names];
  }

  private async loadPlaceholder(gfxId: number): Promise<void> {
    this.ctx.warn(
      `placeholder:${gfxId}`,
      `world: el gfx ${gfxId} no tiene assets; se dibuja la silueta de reserva`,
    );
    this.placeholder = true;
    const { sprites } = this.ctx;
    const meta = await sprites.load("sprite", PLACEHOLDER_GFX);
    if (this.destroyed || meta === null) return;
    await sprites.loadAnims(
      "sprite",
      PLACEHOLDER_GFX,
      ALL_DIRS.map((d) => symbolFor("static", d, true).symbol),
      this.owner,
    );
    if (this.destroyed) return;
    const layer = this.makeLayer(meta, "sprite", PLACEHOLDER_GFX, "", true);
    layer.anim = "static";
    this.layers = [layer];
    this.gfx.tint = PLACEHOLDER_TINT;
    this.gfx.alpha = PLACEHOLDER_ALPHA;
    this.gfx.addChild(layer.clip.root);
    this.startAll();
  }

  private buildMounted(
    mountMeta: SpriteMeta,
    riderMeta: SpriteMeta | null,
  ): void {
    const mount = this.model.look.mount;
    if (mount === null) return;
    const back = this.makeLayer(mountMeta, "sprite", mount.gfxId, "_Back");
    const front = this.makeLayer(mountMeta, "sprite", mount.gfxId, "_Front");
    this.layers = [back, front];
    this.gfx.addChild(back.clip.root);
    if (riderMeta !== null) {
      const holder = new Container({ label: "rider" });
      const layer = this.makeLayer(riderMeta, "rider", mount.riderGfxId, "");
      holder.addChild(layer.clip.root);
      this.rider = { holder, layer };
      this.gfx.addChild(holder);
    }
    this.gfx.addChild(front.clip.root);
    this.startAll();
  }

  private makeLayer(
    meta: SpriteMeta,
    kind: SpriteKind,
    gfx: number,
    layer: AnimLayer,
    bare = false,
  ): Layer {
    const { sprites } = this.ctx;
    const clip = new PartsClip({
      meta,
      texture: (name) => sprites.texture(kind, gfx, name),
      ...(bare
        ? {}
        : {
            zoneColor: (zone: Zone, source: ZoneSource) =>
              this.zoneColor(zone, source),
            holes: this.holes,
          }),
      seed: this.model.id >>> 0,
      warn: (m) => this.ctx.warn(`clip:${kind}:${gfx}:${m}`, m),
    });
    clip.root.label = `${kind}:${gfx}${layer}`;
    return { clip, kind, gfx, layer, anim: this.model.anim };
  }

  // ---- Colores y huecos ----

  /** `self` = colores del actor; `mount` = los de su montura, o los del actor sin montura. */
  private zoneColor(zone: Zone, source: ZoneSource): number | null {
    const look = this.model.look;
    const colors =
      source === "mount" ? (look.mount?.colors ?? look.colors) : look.colors;
    return colors[zone - 1] ?? null;
  }

  private readonly holes: PartsClipHoles = {
    filled: (def: HoleDef) =>
      (this.model.look.accessories[def.accessorySlot] ?? null) !== null,
    fill: (def: HoleDef, slot: Container) => {
      const acc = this.model.look.accessories[def.accessorySlot] ?? null;
      if (acc === null) return;
      const meta = this.accessories.get(acc.symbol);
      if (meta === undefined || meta === null) return;
      // Etiqueta `side + frame` (obvijevan) o `side`; si no existe, la de `default`.
      const label = acc.frame === null ? def.side : `${def.side}${acc.frame}`;
      const side = meta.sides[label] ?? meta.default;
      const tex = this.ctx.sprites.accessoryTexture(acc.symbol, side.tex);
      if (tex === undefined) return;
      const sprite = new CxSprite({
        texture: tex,
        label: `accessory:${acc.symbol}`,
      });
      const a = tex.defaultAnchor;
      sprite.anchor.set(
        a !== undefined && Number.isFinite(a.x) ? a.x : 0,
        a !== undefined && Number.isFinite(a.y) ? a.y : 0,
      );
      slot.addChild(sprite);
    },
  };

  // ---- Reproducción ----

  private applyFlip(): void {
    const { flipX } = symbolFor(
      "static",
      this.model.dir,
      this.model.look.noFlip,
    );
    this.root.scale.x = flipX ? -1 : 1;
  }

  /** Arranca todas las capas en la animación y dirección actuales. */
  private startAll(): void {
    const t = this.ctx.now();
    const mirrored = MIRRORED_DIRS.has(((this.model.dir % 8) + 8) % 8);
    const all =
      this.rider === null ? this.layers : [...this.layers, this.rider.layer];
    for (const l of all) {
      l.anim = this.placeholder ? "static" : this.model.anim;
      l.clip.setMirrored(mirrored);
      this.playLayer(l, l.anim, t, null);
    }
    this.placeRider();
  }

  private playLayer(
    l: Layer,
    anim: string,
    tMs: number,
    lastAnim: string | null,
  ): void {
    const r = resolveSymbol(
      l.clip.meta,
      anim,
      this.model.dir,
      this.model.look.noFlip,
      l.layer,
    );
    l.anim = anim;
    if (r === null) {
      // Ni `<anim><suf>` ni `static<suf>`: la capa no dibuja nada (como el Flash).
      l.clip.play("", tMs);
      return;
    }
    const result = l.clip.play(r.key, tMs, {
      animate: this.ctx.animate,
      lastAnim,
    });
    this.handle(l, result, tMs);
  }

  private handle(l: Layer, r: ClipTick, tMs: number): void {
    if (r.events.length > 0 && this.emitEvents && this.ctx.onAnimEvent) {
      for (const e of r.events) {
        this.ctx.onAnimEvent({
          actorId: this.model.id,
          anim: l.anim,
          type: e.type,
          ...(e.type === "sound" ? { soundId: e.id } : {}),
        });
      }
    }
    if (r.switchTo !== null) {
      // `anim` sin bucle forzado: la animación pedida empieza en `atMs` (README §15.4).
      const previous = l.anim;
      const next = r.switchTo.anim.toLowerCase();
      this.playLayer(l, next, r.switchTo.atMs, previous);
      if (tMs > r.switchTo.atMs) this.handle(l, l.clip.tick(tMs), tMs);
    }
  }

  /** Avanza las capas a `tMs` y recoloca el jinete. */
  tick(tMs: number): void {
    if (this.destroyed) return;
    for (const l of this.layers) this.handle(l, l.clip.tick(tMs), tMs);
    if (this.rider !== null) {
      const l = this.rider.layer;
      this.handle(l, l.clip.tick(tMs), tMs);
      this.placeRider();
    }
  }

  /** El jinete copia la posición del anclaje `c<id>` visible y su rotación y escala locales. */
  private placeRider(): void {
    if (this.rider === null) return;
    let anchor: ClipAnchor | null = null;
    for (let i = this.layers.length - 1; i >= 0 && anchor === null; i--) {
      anchor = this.layers[i]?.clip.anchor("rider") ?? null;
    }
    // Reserva: el mismo frame del símbolo sin capa (`staticR` lleva el anclaje que le falta a
    // `staticR_Front` en las monturas del sprint 08).
    const back = this.layers[0];
    if (anchor === null && back !== undefined) {
      const plain = resolveSymbol(
        back.clip.meta,
        back.anim,
        this.model.dir,
        this.model.look.noFlip,
      );
      if (plain !== null) {
        anchor = anchorAt(back.clip.meta, plain.key, back.clip.frame);
      }
    }
    if (anchor === null) return;
    const h = this.rider.holder;
    h.position.set(anchor.x, anchor.y);
    h.rotation = anchor.rotation;
    h.scale.set(anchor.scaleX, anchor.scaleY);
  }

  /** Cambio de dirección: otro símbolo y el espejo; la animación vuelve a empezar (`setAnim`). */
  setDir(dir: number): void {
    if (dir === this.model.dir) return;
    this.model = { ...this.model, dir };
    this.applyFlip();
    if (this.layers.length > 0) this.startAll();
  }

  /**
   * Otra animación base (sprint 14 en adelante): sube sus páginas y, cuando están, la arranca en
   * todas las capas; mientras tanto sigue la anterior (README §15.6).
   */
  setAnim(anim: string): void {
    const name = this.animAlias(anim.toLowerCase());
    if (name === this.model.anim) return;
    this.model = { ...this.model, anim: name };
    if (this.placeholder || this.layers.length === 0) return;
    const { sprites } = this.ctx;
    const mount = this.model.look.mount;
    const loads =
      mount === null
        ? [
            sprites.loadAnims(
              this.bodyKind,
              this.model.look.gfxId,
              this.animNames([""]),
              this.owner,
            ),
          ]
        : [
            sprites.loadAnims(
              "sprite",
              mount.gfxId,
              this.animNames(["_Back", "_Front"]),
              this.owner,
            ),
            sprites.loadAnims(
              "rider",
              mount.riderGfxId,
              this.animNames([""]),
              this.owner,
            ),
          ];
    void Promise.all(loads).then(() => {
      if (!this.destroyed && this.model.anim === name) this.startAll();
    });
  }

  /** Accesorios cargados más tarde, colores o páginas nuevas: redibuja. */
  refresh(): void {
    for (const c of this.clips) c.refresh();
  }

  /** Rectángulo de la animación dibujada en coordenadas de `gfx` (montado: `_Back` y `_Front` unidos). */
  bounds(): Bounds | null {
    let out: [number, number, number, number] | null = null;
    for (const l of this.layers) {
      const b = l.clip.bounds();
      // Una capa vacía (`staticR_Front` de las monturas) publica `[0, 0, 0, 0]`.
      if (b === null || (b[0] === b[1] && b[2] === b[3])) continue;
      out =
        out === null
          ? [b[0], b[1], b[2], b[3]]
          : [
              Math.min(out[0], b[0]),
              Math.max(out[1], b[1]),
              Math.min(out[2], b[2]),
              Math.max(out[3], b[3]),
            ];
    }
    return out;
  }

  /** `yMin` para la etiqueta (README §15.9): la del cuerpo, o la de `_Front` si va montado. */
  labelTop(): number | null {
    const b = this.bounds();
    let top = b === null ? null : b[2];
    // Montado: también la cabeza del jinete (su caja, colocada en el anclaje).
    const r = this.rider;
    const rb = r?.layer.clip.bounds() ?? null;
    if (r !== null && rb !== null) {
      const y = r.holder.y + rb[2] * r.holder.scale.y;
      top = top === null ? y : Math.min(top, y);
    }
    return top;
  }

  /** ¿Contiene el punto `(x, y)` del espacio de la capa (`object2`)? */
  hitTest(x: number, y: number): boolean {
    const b = this.bounds();
    if (b === null || !this.root.visible) return false;
    const sx = this.root.scale.x * this.gfx.scale.x;
    const sy = this.root.scale.y * this.gfx.scale.y;
    if (sx === 0 || sy === 0) return false;
    const lx = (x - this.root.x) / sx;
    const ly = (y - this.root.y) / sy;
    return lx >= b[0] && lx <= b[1] && ly >= b[2] && ly <= b[3];
  }

  /**
   * Destruye contenedores y sprites (nunca texturas, README §15.13). Suelta su dueño en la
   * `SpriteLibrary` ya o, con `releaseAfter`, cuando esa promesa termine (la vista que la sustituye
   * ya retiene lo compartido).
   */
  destroy(releaseAfter?: Promise<unknown>): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const l of this.layers) l.clip.destroy();
    this.rider?.layer.clip.destroy();
    this.layers = [];
    this.rider = null;
    this.root.destroy({ children: true });
    const { sprites } = this.ctx;
    if (releaseAfter === undefined) sprites.release(this.owner);
    else {
      void releaseAfter.finally(() => sprites.release(this.owner));
    }
  }
}
