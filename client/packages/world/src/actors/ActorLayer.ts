/**
 * Capa de actores de una escena (sprint 13, T6; README §15.7 a §15.10): una `ActorView` por actor
 * en `object2` con su hueco de profundidad, seguidores y miembros extra de grupo como vistas
 * propias, etiquetas en `overlay` y el actor bajo el puntero. La crea `WorldView` con cada escena
 * construida y se destruye con ella.
 */

import type { SpriteLibrary } from "@dc/assets-runtime";
import type { ActorMovement, WorldMapModel } from "@dc/game-core";
import {
  cellToScreen,
  findPath,
  movementTimeline,
  neighbor,
  type Point,
  spriteYOffset,
} from "@dc/game-core/rules";
import type { Container } from "pixi.js";
import {
  creatureAnim,
  creatureKind,
  creatureLook,
  sameCreature,
} from "../fight/Creatures";
import { spriteZIndex } from "../layers";
import type {
  ActorAnimEvent,
  ActorOptions,
  CreatureSprite,
  FollowerLook,
  WorldActorAnim,
  WorldActorModel,
} from "../types";
import { ActorMotion, type MotionSample } from "./ActorMotion";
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
  /** ms desde `mount` (reloj de las animaciones). */
  now(): number;
  /**
   * Reloj de la sesión (`WorldViewOptions.now`), el mismo en que se marca `ActorMovement.startedAt`:
   * con él se calcula dónde está un actor en movimiento. Por defecto, `now`.
   */
  sessionNow?(): number;
  warn(message: string): void;
  onAnimEvent(e: ActorAnimEvent): void;
  /** Para los tests sin DOM: sustituye la creación de etiquetas (`Text` de Pixi). */
  createLabel?: typeof createLabel;
  /**
   * Modo Criaturas (sprint 18): sprite que sustituye al actor, o `null`. Se consulta al crear la
   * vista principal y en `refreshCreature`.
   */
  creatureOf?(id: number): CreatureSprite | null;
}

interface Placed {
  view: ActorView;
  cell: number;
  k: number;
  /** Movimiento en curso (el actor, o un seguidor que va detrás de su padre). */
  motion: ActorMotion | null;
}

/** Retardo de un seguidor (`SpriteHandler.as:546-566`): 400 ms si estaba en la celda del padre. */
/** Dónde parte un seguidor: su celda lógica y, si ya camina, su posición interpolada. */
interface LinkedStart {
  cell: number;
  pos: Point | null;
}

const FOLLOWER_DELAY_MS = 200;
const FOLLOWER_DELAY_SAME_CELL_MS = 400;
/** Holgura tras el final del padre en que una escena reconstruida aún recrea a los seguidores. */
const FOLLOWER_REBUILD_SLACK_MS = 3000;
/** Opacidad de la vista fantasma (`GHOSTVIEW_SPRITE_ALPHA = 60`, `ank/battlefield/Constants.as:28`). */
const GHOST_ALPHA = 0.6;

interface Entry {
  model: WorldActorModel;
  main: Placed;
  linked: Placed[];
  label: Container | null;
  /** Animación forzada vigente (`actor.anim`, 501); `null` = `static`. */
  forced: WorldActorAnim | null;
  /** Criatura dibujada en lugar del actor (sprint 18); `null` = el actor. */
  creature: CreatureSprite | null;
  /** Animación de pelea pasajera (`casterAnim`, sprint 18) y su fin en ms de `now()`. */
  transient: { name: string; until: number } | null;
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

  /**
   * Sprint 29 (T8): punto sobre la cabeza del actor (la base de su etiqueta, §15.9) en el espacio
   * del mapa, donde va el logo de archimonstruo; `null` si no tiene vista o no se dibuja.
   */
  headOf(id: number): { x: number; y: number } | null {
    const e = this.entries.get(id);
    if (e === undefined || this.destroyed) return null;
    const root = e.main.view.root;
    if (!root.visible) return null;
    return {
      x: root.x,
      y: labelBaseY(root.y, e.main.view.labelTop(), e.model.look.scaleY),
    };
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
    const creature = this.opts.creatureOf?.(model.id) ?? null;
    const main = this.place(
      model.id,
      { look: model.look, anim: model.anim?.name ?? null },
      model.cell,
      model.dir,
      true,
      creature,
    );
    const entry: Entry = {
      model,
      main,
      linked: [],
      label: null,
      forced: model.anim,
      creature,
      transient: null,
    };
    entry.linked = this.placeLinked(model);
    this.entries.set(model.id, entry);
    // Escena reconstruida a mitad de movimiento: el actor aparece donde va ahora.
    if (model.movement !== null) this.startMotion(entry, model.movement, null);
    this.applyRest(entry);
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
    const moving = model.movement !== prev.movement && model.movement !== null;
    if (prev.look !== model.look) {
      // Otra apariencia: vista nueva antes de soltar la vieja (comparten páginas).
      const old = entry.main;
      this.slots.release(old.cell, old.k);
      entry.main = this.place(
        model.id,
        { look: model.look, anim: model.anim?.name ?? null },
        model.cell,
        model.dir,
        true,
        entry.creature,
      );
      entry.main.motion = old.motion;
      old.view.destroy(entry.main.view.ready);
    } else {
      if (prev.cell !== model.cell || prev.addedSeq !== model.addedSeq) {
        this.slots.release(entry.main.cell, entry.main.k);
        entry.main.cell = model.cell;
        entry.main.k = this.slots.acquire(model.cell);
        this.position(entry.main);
      }
      if (prev.dir !== model.dir && entry.main.motion === null && !moving) {
        entry.main.view.setDir(model.dir);
      }
    }
    if (!sameAnim(prev.anim, model.anim)) {
      entry.forced = model.anim;
      this.applyRest(entry);
    }
    const rebuild =
      prev.followers !== model.followers || prev.look !== model.look;
    if (
      rebuild ||
      (!moving &&
        (prev.cell !== model.cell ||
          prev.dir !== model.dir ||
          prev.addedSeq !== model.addedSeq))
    ) {
      this.relink(entry, rebuild);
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
    if (
      before.showAllNames !== next.showAllNames ||
      before.hoverLabel !== next.hoverLabel
    ) {
      for (const e of this.entries.values()) this.syncLabel(e);
    }
    if ((before.ghostView ?? false) !== (next.ghostView ?? false)) {
      const alpha = this.ghostAlpha();
      for (const e of this.entries.values()) {
        for (const p of [e.main, ...e.linked]) p.view.root.alpha = alpha;
      }
    }
  }

  /** Opacidad de las vistas: 0,6 con la vista fantasma (`GHOSTVIEW_SPRITE_ALPHA`), 1 sin ella. */
  private ghostAlpha(): number {
    return this.options.ghostView === true ? GHOST_ALPHA : 1;
  }

  // ---- Movimiento y animaciones (sprint 14, T5) ----

  /** Reloj de la sesión: el de `ActorMovement.startedAt`. */
  private sessionNow(): number {
    return (this.opts.sessionNow ?? this.opts.now)();
  }

  /** `actor.moved`: el actor empieza el movimiento de su modelo (va detrás de `actor.changed`). */
  move(id: number, movement: ActorMovement | null): void {
    const entry = this.entries.get(id);
    if (entry === undefined) return;
    if (movement === null) {
      this.finishMotion(entry);
      return;
    }
    // Un seguidor que aún camina parte de donde está, no de su destino anterior.
    const now = this.sessionNow();
    const starts: LinkedStart[] = entry.linked.map((p) => {
      if (p.motion === null) return { cell: p.cell, pos: null };
      const s = p.motion.sample(now);
      return { cell: s.logicalCell, pos: s.pos };
    });
    this.startMotion(entry, movement, starts);
  }

  /** `actor.anim`: animación forzada nueva, o `null` para volver a `static`. */
  setForcedAnim(id: number, anim: WorldActorAnim | null): void {
    const entry = this.entries.get(id);
    if (entry === undefined) return;
    entry.forced = anim;
    this.applyRest(entry);
  }

  /**
   * Modo Criaturas (sprint 18): vuelve a mirar `creatureOf` y, si cambió, sustituye la vista
   * principal (la nueva antes de soltar la vieja, como un cambio de apariencia).
   */
  refreshCreature(id: number): void {
    const entry = this.entries.get(id);
    if (entry === undefined) return;
    const next = this.opts.creatureOf?.(id) ?? null;
    if (sameCreature(entry.creature, next)) return;
    entry.creature = next;
    const old = entry.main;
    this.slots.release(old.cell, old.k);
    entry.main = this.place(
      id,
      { look: entry.model.look, anim: this.restName(entry) },
      old.cell,
      old.view.dir,
      true,
      next,
    );
    entry.main.motion = old.motion;
    if (old.motion !== null) {
      entry.main.view.root.position.copyFrom(old.view.root.position);
    }
    old.view.destroy(entry.main.view.ready);
  }

  /** Criatura dibujada en lugar del actor (tests y diagnóstico). */
  creatureOf(id: number): CreatureSprite | null {
    return this.entries.get(id)?.creature ?? null;
  }

  /** Modelo que dibuja la capa ahora (puede ir por detrás del vigente en pelea, sprint 18). */
  modelOf(id: number): WorldActorModel | undefined {
    return this.entries.get(id)?.model;
  }

  /**
   * Deslizamiento de pelea (`slide`, sprint 18): aplica `model` y lleva al actor en línea recta
   * desde la celda dibujada hasta la suya en modo `slide`. Devuelve la duración (ms).
   */
  slide(model: WorldActorModel): number {
    const entry = this.entries.get(model.id);
    if (entry === undefined) {
      this.add(model);
      return 0;
    }
    const from = entry.main.cell;
    this.change(model);
    if (from === model.cell) return 0;
    const cells = straightCells(this.opts.map, from, model.cell);
    const timeline = movementTimeline(this.opts.map, cells, {
      mode: "slide",
      mounted: false,
    });
    this.move(model.id, {
      gaId: null,
      cells,
      startedAt: this.sessionNow(),
      mode: "slide",
      mounted: false,
      timeline,
    });
    return timeline.totalMs;
  }

  /** Ids de los actores con vista (tests y diagnóstico). */
  ids(): number[] {
    return [...this.entries.keys()];
  }

  /**
   * Animación de pelea pasajera (`casterAnim`, sprint 18): se reproduce ya y, a los `durationMs`
   * de `now()`, el actor vuelve a su reposo (`static` o la forzada).
   */
  playAnim(id: number, anim: string, durationMs: number): void {
    const entry = this.entries.get(id);
    if (entry === undefined) return;
    const name = anim.toLowerCase();
    entry.transient = { name, until: this.opts.now() + durationMs };
    if (entry.main.motion === null) entry.main.view.setAnim(name);
  }

  /** Animación en reposo: la pasajera, la forzada si no ha vencido, si no `static`. */
  private restName(entry: Entry): string {
    const tr = entry.transient;
    if (tr !== null) {
      if (this.opts.now() < tr.until) return tr.name;
      entry.transient = null;
    }
    const f = entry.forced;
    if (f === null) return "static";
    if (f.until !== null && this.sessionNow() >= f.until) return "static";
    return f.name;
  }

  /** Pone la animación en reposo si el actor no está andando. */
  private applyRest(entry: Entry): void {
    if (entry.main.motion !== null) return;
    entry.main.view.setAnim(this.restName(entry));
  }

  private startMotion(
    entry: Entry,
    movement: ActorMovement,
    linkedStarts: LinkedStart[] | null,
  ): void {
    const now = this.sessionNow();
    if (
      now - movement.startedAt >
      movement.timeline.totalMs + FOLLOWER_REBUILD_SLACK_MS
    ) {
      // Vencido: el actor queda ya en su celda (antes se quedaba donde lo dejó el último
      // fotograma, a mitad de camino o en el origen; prueba manual del 29-oct, hallazgo 11).
      this.finishMotion(entry);
      return;
    }
    entry.main.motion = new ActorMotion(movement);
    this.startLinked(entry, movement, linkedStarts);
    this.stepMotion(entry, now);
  }

  /** Cada seguidor camina hasta su hueco alrededor del destino, 200 o 400 ms después del padre. */
  private startLinked(
    entry: Entry,
    movement: ActorMovement,
    linkedStarts: LinkedStart[] | null,
  ): void {
    if (entry.linked.length === 0) return;
    const { map } = this.opts;
    const model = entry.model;
    const links = this.shownLinks(model);
    const origin = movement.cells[0] as number;
    const startDir = movement.timeline.steps[0]?.dir ?? model.dir;
    const starts: LinkedStart[] =
      linkedStarts ??
      followerCells(map, origin, startDir, links).map((cell) => ({
        cell,
        pos: null,
      }));
    const targets = followerCells(map, model.cell, model.dir, links);
    entry.linked.forEach((p, i) => {
      const start = starts[i] ?? { cell: p.cell, pos: null };
      const from = start.cell;
      const to = targets[i] ?? from;
      this.slots.release(p.cell, p.k);
      p.cell = to;
      p.k = this.slots.acquire(to);
      const path =
        from === to
          ? []
          : findPath(map, from, to, { fight: false, diagonals: false });
      if (path === null || path.length === 0) {
        p.motion = null;
        this.position(p);
        return;
      }
      const cells = [from, ...path];
      const timeline = movementTimeline(map, cells, {
        mode: movement.mode,
        mounted: false,
        ...(start.pos !== null ? { from: start.pos } : {}),
      });
      p.motion = new ActorMotion(
        { cells, timeline, mode: movement.mode, startedAt: movement.startedAt },
        from === origin ? FOLLOWER_DELAY_SAME_CELL_MS : FOLLOWER_DELAY_MS,
      );
      // Sigue en su celda de partida hasta que le toque.
      const pos = timeline.steps[0]?.from;
      if (pos !== undefined) p.view.root.position.set(pos.x, pos.y);
      p.view.root.zIndex = spriteZIndex(from, p.k);
    });
  }

  /** Termina el movimiento ya: los actores quedan en su celda y en reposo. */
  private finishMotion(entry: Entry): void {
    for (const p of [entry.main, ...entry.linked]) {
      p.motion = null;
      this.position(p);
    }
    this.applyRest(entry);
  }

  /** Coloca, orienta y anima las vistas que están en movimiento; cierra las que terminaron. */
  private stepMotion(entry: Entry, now: number): void {
    const main = entry.main;
    if (main.motion !== null) {
      const s = main.motion.sample(now);
      if (s.done) {
        main.motion = null;
        this.position(main);
        if (s.dir !== null) main.view.setDir(s.dir);
        main.view.setAnim(this.restName(entry));
      } else {
        this.drive(main, s);
      }
    } else if (entry.forced?.until != null && now >= entry.forced.until) {
      entry.forced = null;
      main.view.setAnim(this.restName(entry));
    } else if (
      entry.transient !== null &&
      this.opts.now() >= entry.transient.until
    ) {
      entry.transient = null;
      main.view.setAnim(this.restName(entry));
    }
    entry.linked.forEach((p) => {
      if (p.motion === null) return;
      const s = p.motion.sample(now);
      if (s.done) {
        p.motion = null;
        this.position(p);
        if (s.dir !== null) p.view.setDir(s.dir);
        p.view.setAnim("static");
      } else {
        this.drive(p, s);
      }
    });
  }

  /**
   * Invariante (prueba manual del 29-oct, hallazgo 11): sin animación en curso, la vista está en
   * su celda. Es lo que hace el Flash en cada `GTM` con los sprites cuya secuencia no se está
   * reproduciendo (`setSpritePosition`, `dofus/aks/Game.as:477-486`); aquí se comprueba en cada
   * fotograma y solo se recoloca si algo la dejó fuera.
   */
  private keepAtRest(p: Placed): void {
    if (p.motion !== null) return;
    const root = p.view.root;
    const at = this.restPoint(p.cell);
    if (root.x === at.x && root.y === at.y) return;
    this.position(p);
    this.ctx.warn(
      "actor-rest",
      `world: un actor estaba fuera de su celda ${p.cell} sin animación; recolocado`,
    );
  }

  private drive(p: Placed, s: MotionSample): void {
    if (s.pos !== null) p.view.root.position.set(s.pos.x, s.pos.y);
    if (s.dir !== null) p.view.setDir(s.dir);
    p.view.setAnim(s.anim);
    p.view.root.zIndex = spriteZIndex(s.depthCell, p.k);
  }

  // ---- Colocación ----

  private place(
    id: number,
    model: { look: WorldActorModel["look"]; anim: string | null },
    cell: number,
    dir: number,
    emitEvents: boolean,
    creature: CreatureSprite | null = null,
  ): Placed {
    const view = new ActorView(
      {
        id,
        look:
          creature === null ? model.look : creatureLook(model.look, creature),
        dir,
        anim: model.anim ?? "static",
      },
      this.ctx,
      creature === null
        ? { emitEvents }
        : {
            emitEvents,
            bodyKind: creatureKind(creature),
            animAlias: creatureAnim,
          },
    );
    const placed: Placed = {
      view,
      cell,
      k: this.slots.acquire(cell),
      motion: null,
    };
    this.position(placed);
    view.root.alpha = this.ghostAlpha();
    this.opts.object2.addChild(view.root);
    this.pending.push(view.ready);
    return placed;
  }

  /** Punto de reposo de una vista en `cell` (espacio del mapa). */
  private restPoint(cell: number): Point {
    const { map } = this.opts;
    const data = map.cells[cell];
    const pos = cellToScreen(cell, map.width, data?.groundLevel ?? 7);
    return {
      x: pos.x,
      y: pos.y + (data === undefined ? 0 : spriteYOffset(data)),
    };
  }

  private position(p: Placed): void {
    const at = this.restPoint(p.cell);
    p.view.root.position.set(at.x, at.y);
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
        { look: f.look, anim: null },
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
      (this.options.showAllNames ||
        (this.hovered === entry.model.id && this.options.hoverLabel !== false));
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
    const sessionNow = this.sessionNow();
    for (const e of this.entries.values()) {
      this.stepMotion(e, sessionNow);
      this.keepAtRest(e.main);
      for (const p of e.linked) this.keepAtRest(p);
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

/** Celdas en línea recta de `from` a `to` (un empuje); `[from, to]` si no están alineadas. */
function straightCells(map: WorldMapModel, from: number, to: number): number[] {
  for (let dir = 0; dir < 8; dir++) {
    const cells = [from];
    let cur = from;
    for (let i = 0; i < 64; i++) {
      const n = neighbor(cur, dir, map.width, map.cellCount);
      if (n === null) break;
      cells.push(n);
      if (n === to) return cells;
      cur = n;
    }
  }
  return [from, to];
}

function sameAnim(a: WorldActorAnim | null, b: WorldActorAnim | null): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  return a.name === b.name && a.loop === b.loop && a.until === b.until;
}
