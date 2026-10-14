/**
 * Capa de actores de una escena (sprint 13, T6; README §15.7 a §15.10): una `ActorView` por actor
 * en `object2` con su hueco de profundidad, seguidores y miembros extra de grupo como vistas
 * propias, etiquetas en `overlay` y el actor bajo el puntero. La crea `WorldView` con cada escena
 * construida y se destruye con ella.
 */

import type { SpriteLibrary } from "@dc/assets-runtime";
import type { WorldMapModel } from "@dc/game-core";
import { cellToScreen, spriteYOffset } from "@dc/game-core/rules";
import type { Container } from "pixi.js";

import { spriteZIndex } from "../layers";
import type {
  ActorAnimEvent,
  ActorOptions,
  FollowerLook,
  WorldActorModel,
} from "../types";
import { ActorView, type ActorViewContext } from "./ActorView";
import { DepthSlots } from "./depth";
import { followerCells, groupMemberDir, LINKED_SPRITE_DIR } from "./followers";
import { createLabel, labelBaseY } from "./labels";

export interface ActorLayerOptions {
  map: WorldMapModel;
  object2: Container;
  overlay: Container;
  sprites: SpriteLibrary;
  animate: boolean;
  options: ActorOptions;
  now(): number;
  warn(message: string): void;
  onAnimEvent(e: ActorAnimEvent): void;
  /** Para los tests sin DOM: sustituye la creación de etiquetas (`Text` de Pixi). */
  createLabel?: typeof createLabel;
}

interface Placed {
  view: ActorView;
  cell: number;
  k: number;
}

interface Entry {
  model: WorldActorModel;
  main: Placed;
  linked: Placed[];
  label: Container | null;
}

export class ActorLayer {
  private readonly opts: ActorLayerOptions;
  private readonly entries = new Map<number, Entry>();
  private readonly slots = new DepthSlots();
  private readonly ctx: ActorViewContext;
  private readonly warned = new Set<string>();
  private options: ActorOptions;
  private hovered: number | null = null;
  private pending: Promise<void>[] = [];
  private destroyed = false;

  constructor(opts: ActorLayerOptions) {
    this.opts = opts;
    this.options = { ...opts.options };
    this.ctx = {
      sprites: opts.sprites,
      animate: opts.animate,
      now: opts.now,
      warn: (key, message) => {
        if (this.warned.has(key)) return;
        this.warned.add(key);
        opts.warn(message);
      },
      onAnimEvent: (e) => opts.onAnimEvent(e),
    };
  }

  /** Número de vistas vivas (actores, seguidores y miembros). */
  get viewCount(): number {
    let n = 0;
    for (const e of this.entries.values()) n += 1 + e.linked.length;
    return n;
  }

  /** Vista principal de un actor (tests y diagnóstico). */
  view(id: number): ActorView | undefined {
    return this.entries.get(id)?.main.view;
  }

  /** Vistas enlazadas (seguidores y miembros) de un actor. */
  linkedViews(id: number): readonly ActorView[] {
    return this.entries.get(id)?.linked.map((p) => p.view) ?? [];
  }

  /** Resuelve cuando todas las vistas pedidas hasta ahora tienen su carga inicial. */
  async ready(): Promise<void> {
    while (this.pending.length > 0) {
      const batch = this.pending;
      this.pending = [];
      await Promise.all(batch);
    }
  }

  // ---- Altas, bajas y cambios ----

  /** Varios actores a la vez en orden de `addedSeq` (el que llegó antes queda detrás). */
  addAll(models: Iterable<WorldActorModel>): void {
    const list = [...models].sort((a, b) => a.addedSeq - b.addedSeq);
    for (const m of list) this.add(m);
  }

  add(model: WorldActorModel): void {
    if (this.destroyed) return;
    if (this.entries.has(model.id)) {
      this.change(model);
      return;
    }
    const main = this.place(model.id, model, model.cell, model.dir, true);
    const entry: Entry = { model, main, linked: [], label: null };
    entry.linked = this.placeLinked(model);
    this.entries.set(model.id, entry);
    this.syncLabel(entry);
  }

  remove(id: number): void {
    const entry = this.entries.get(id);
    if (entry === undefined) return;
    this.entries.delete(id);
    this.dropPlaced(entry.main);
    for (const p of entry.linked) this.dropPlaced(p);
    entry.label?.destroy({ children: true });
    if (this.hovered === id) this.hovered = null;
  }

  change(model: WorldActorModel): void {
    const entry = this.entries.get(model.id);
    if (entry === undefined) {
      this.add(model);
      return;
    }
    const prev = entry.model;
    entry.model = model;
    if (prev.look !== model.look) {
      // Otra apariencia: vista nueva antes de soltar la vieja (comparten páginas).
      const old = entry.main;
      this.slots.release(old.cell, old.k);
      entry.main = this.place(model.id, model, model.cell, model.dir, true);
      old.view.destroy(entry.main.view.ready);
    } else {
      if (prev.cell !== model.cell || prev.addedSeq !== model.addedSeq) {
        this.slots.release(entry.main.cell, entry.main.k);
        entry.main.cell = model.cell;
        entry.main.k = this.slots.acquire(model.cell);
        this.position(entry.main);
      }
      if (prev.dir !== model.dir) entry.main.view.setDir(model.dir);
      if (prev.anim !== model.anim) entry.main.view.setAnim(model.anim);
    }
    if (
      prev.followers !== model.followers ||
      prev.look !== model.look ||
      prev.cell !== model.cell ||
      prev.dir !== model.dir ||
      prev.addedSeq !== model.addedSeq
    ) {
      this.relink(
        entry,
        prev.followers !== model.followers || prev.look !== model.look,
      );
    }
    if (prev.label !== model.label || prev.cell !== model.cell) {
      entry.label?.destroy({ children: true });
      entry.label = null;
      this.syncLabel(entry);
    }
  }

  setOptions(next: ActorOptions): void {
    const before = this.options;
    this.options = { ...next };
    if (before.viewAllMonstersInGroup !== next.viewAllMonstersInGroup) {
      for (const e of this.entries.values()) this.relink(e, true);
    }
    if (before.showAllNames !== next.showAllNames) {
      for (const e of this.entries.values()) this.syncLabel(e);
    }
  }

  // ---- Colocación ----

  private place(
    id: number,
    model: { look: WorldActorModel["look"]; anim: string },
    cell: number,
    dir: number,
    emitEvents: boolean,
  ): Placed {
    const view = new ActorView(
      { id, look: model.look, dir, anim: model.anim },
      this.ctx,
      { emitEvents },
    );
    const placed: Placed = { view, cell, k: this.slots.acquire(cell) };
    this.position(placed);
    this.opts.object2.addChild(view.root);
    this.pending.push(view.ready);
    return placed;
  }

  private position(p: Placed): void {
    const { map } = this.opts;
    const cell = map.cells[p.cell];
    const pos = cellToScreen(p.cell, map.width, cell?.groundLevel ?? 7);
    const dy = cell === undefined ? 0 : spriteYOffset(cell);
    p.view.root.position.set(pos.x, pos.y + dy);
    p.view.root.zIndex = spriteZIndex(p.cell, p.k);
  }

  private dropPlaced(p: Placed): void {
    this.slots.release(p.cell, p.k);
    p.view.destroy();
  }

  /** Seguidores siempre; miembros extra de un grupo solo con `viewAllMonstersInGroup`. */
  private shownLinks(model: WorldActorModel): FollowerLook[] {
    return model.followers.filter(
      (f) => f.role === "follower" || this.options.viewAllMonstersInGroup,
    );
  }

  private placeLinked(model: WorldActorModel): Placed[] {
    const links = this.shownLinks(model);
    if (links.length === 0) return [];
    const cells = followerCells(this.opts.map, model.cell, model.dir, links);
    let member = 0;
    return links.map((f, i) => {
      const dir =
        f.role === "groupMember" ? groupMemberDir(++member) : LINKED_SPRITE_DIR;
      return this.place(
        model.id,
        { look: f.look, anim: "static" },
        cells[i] ?? model.cell,
        dir,
        false,
      );
    });
  }

  /** Recalcula las celdas de los enlazados (o los rehace si cambió su lista). */
  private relink(entry: Entry, rebuild: boolean): void {
    if (rebuild) {
      const old = entry.linked;
      for (const p of old) this.slots.release(p.cell, p.k);
      entry.linked = this.placeLinked(entry.model);
      const ready = Promise.all(entry.linked.map((p) => p.view.ready));
      for (const p of old) p.view.destroy(ready);
      return;
    }
    const links = this.shownLinks(entry.model);
    const cells = followerCells(
      this.opts.map,
      entry.model.cell,
      entry.model.dir,
      links,
    );
    entry.linked.forEach((p, i) => {
      const cell = cells[i] ?? entry.model.cell;
      if (cell === p.cell) return;
      this.slots.release(p.cell, p.k);
      p.cell = cell;
      p.k = this.slots.acquire(cell);
      this.position(p);
    });
  }

  // ---- Etiquetas e interacción ----

  private syncLabel(entry: Entry): void {
    const visible =
      entry.model.label !== null &&
      (this.options.showAllNames || this.hovered === entry.model.id);
    if (!visible) {
      if (entry.label !== null) entry.label.visible = false;
      return;
    }
    const label = entry.model.label;
    if (label === null) return;
    if (entry.label === null) {
      entry.label = (this.opts.createLabel ?? createLabel)(label);
      this.opts.overlay.addChild(entry.label);
    }
    const root = entry.main.view.root;
    entry.label.position.set(
      root.x,
      labelBaseY(root.y, entry.main.view.labelTop(), entry.model.look.scaleY),
    );
    entry.label.visible = true;
  }

  /** Actor bajo el puntero (el padre si es un seguidor); `null` si ninguno. */
  setHover(id: number | null): void {
    if (id === this.hovered) return;
    const prev = this.hovered;
    this.hovered = id;
    const before = prev === null ? undefined : this.entries.get(prev);
    if (before !== undefined) this.syncLabel(before);
    const now = id === null ? undefined : this.entries.get(id);
    if (now !== undefined) this.syncLabel(now);
  }

  /**
   * Actor bajo el punto `(x, y)` del mapa (README §15.10): el de mayor `zIndex` cuyo rectángulo
   * contiene el punto; un seguidor o miembro devuelve el id de su padre.
   */
  actorAt(x: number, y: number): number | null {
    let best: { id: number; z: number } | null = null;
    for (const [id, e] of this.entries) {
      for (const p of [e.main, ...e.linked]) {
        const z = p.view.root.zIndex;
        if (best !== null && z <= best.z) continue;
        if (p.view.hitTest(x, y)) best = { id, z };
      }
    }
    return best?.id ?? null;
  }

  tick(tMs: number): void {
    if (this.destroyed) return;
    for (const e of this.entries.values()) {
      e.main.view.tick(tMs);
      for (const p of e.linked) p.view.tick(tMs);
      if (e.label?.visible === true) this.syncLabel(e);
    }
  }

  /**
   * Destruye las vistas y etiquetas. Con `releaseAfter`, los dueños se sueltan cuando esa promesa
   * termina (la escena siguiente ya retiene lo suyo, README §15.6).
   */
  destroy(releaseAfter?: Promise<unknown>): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const e of this.entries.values()) {
      e.main.view.destroy(releaseAfter);
      for (const p of e.linked) p.view.destroy(releaseAfter);
      e.label?.destroy({ children: true });
    }
    this.entries.clear();
  }
}
