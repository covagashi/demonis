/**
 * Números flotantes de la pelea (sprint 18, T4; `docs/fight-ui.md` §5): daño, cura, PA y PM sobre
 * la cabeza del luchador, en la capa `overlay`. Cola propia por actor: uno cada
 * `FX_TIMINGS.pointsMs` (800 ms); no bloquea el secuenciador.
 *
 * Texto `--font-ui` negrita de 14 px de Flash con borde negro de 3 px; sube 30 px en 800 ms y su
 * alfa pasa de 1 a 0 en los últimos 300 ms. Colores del Flash (`dofus/Constants.as`): daño
 * `0xFF3300`, cura `0x33CC33`, PA `0x3399FF`, PM `0x66CC00`.
 */

import { type Container, Text, TextStyle } from "pixi.js";

import { labelBaseY } from "../actors/labels";
import type { FxCommand } from "../types";
import { FX_TIMINGS } from "./constants";
import type { FighterViews } from "./TeamMarks";

export type PointsCommand = Extract<FxCommand, { kind: "points" }>;
export type PointsStyle = PointsCommand["style"];

export const POINTS_COLORS: Readonly<Record<PointsStyle, number>> = {
  damage: 0xff3300,
  heal: 0x33cc33,
  ap: 0x3399ff,
  mp: 0x66cc00,
};
export const POINTS_FONT_SIZE = 14;
export const POINTS_STROKE = 3;
/** Subida total en `pointsMs`. */
export const POINTS_RISE = 30;
/** Duración del desvanecimiento final. */
export const POINTS_FADE_MS = 300;
/** `--font-ui` de `packages/ui/src/tokens.css`. */
const FONT_UI = 'Verdana, Tahoma, "DejaVu Sans", sans-serif';

/** Desplazamiento y alfa de un número a `elapsed` ms de empezar. */
export function pointsPose(elapsed: number): { dy: number; alpha: number } {
  const total = FX_TIMINGS.pointsMs;
  const t = Math.min(Math.max(elapsed, 0), total);
  const fadeFrom = total - POINTS_FADE_MS;
  const alpha =
    t <= fadeFrom ? 1 : Math.max(0, 1 - (t - fadeFrom) / POINTS_FADE_MS);
  return { dy: -(POINTS_RISE * t) / total, alpha };
}

const styles = new Map<number, TextStyle>();

function defaultText(text: string, color: number): Container {
  let style = styles.get(color);
  if (style === undefined) {
    style = new TextStyle({
      fontFamily: FONT_UI,
      fontWeight: "bold",
      fontSize: POINTS_FONT_SIZE,
      fill: color,
      stroke: { color: 0x000000, width: POINTS_STROKE, join: "round" },
      align: "center",
    });
    styles.set(color, style);
  }
  const node = new Text({ text, style });
  node.anchor.set(0.5, 1);
  node.resolution = 2;
  node.eventMode = "none";
  return node;
}

interface Shown {
  node: Container;
  startedAt: number;
  base: { x: number; y: number };
}

interface Lane {
  queue: PointsCommand[];
  shown: Shown | null;
  /** Inicio del último número (el siguiente espera `pointsMs` desde aquí). */
  lastStart: number;
}

export interface PointsOptions {
  /** Para los tests sin DOM: sustituye la creación del `Text` de Pixi. */
  createText?: (text: string, color: number) => Container;
}

export class Points {
  private readonly lanes = new Map<number, Lane>();
  /** Última posición de cada actor (un muerto ya quitado aún enseña sus números). */
  private readonly lastPos = new Map<number, { x: number; y: number }>();
  private readonly createText: (text: string, color: number) => Container;

  constructor(
    private readonly overlay: Container,
    private readonly actors: FighterViews,
    options: PointsOptions = {},
  ) {
    this.createText = options.createText ?? defaultText;
  }

  add(cmd: PointsCommand, nowMs: number): void {
    let lane = this.lanes.get(cmd.actorId);
    if (lane === undefined) {
      lane = {
        queue: [],
        shown: null,
        lastStart: Number.NEGATIVE_INFINITY,
      };
      this.lanes.set(cmd.actorId, lane);
    }
    lane.queue.push(cmd);
    this.advance(cmd.actorId, lane, nowMs);
  }

  /** Número visible de un actor (tests). */
  shownOf(actorId: number): Container | null {
    return this.lanes.get(actorId)?.shown?.node ?? null;
  }

  /** Números en espera de un actor (sin contar el visible). */
  pendingOf(actorId: number): number {
    return this.lanes.get(actorId)?.queue.length ?? 0;
  }

  /** `true` si no queda ningún número visible ni en cola. */
  idle(): boolean {
    for (const lane of this.lanes.values()) {
      if (lane.shown !== null || lane.queue.length > 0) return false;
    }
    return true;
  }

  tick(nowMs: number): void {
    for (const [id, lane] of this.lanes) {
      this.advance(id, lane, nowMs);
      if (lane.shown === null && lane.queue.length === 0) this.lanes.delete(id);
    }
  }

  clear(): void {
    for (const lane of this.lanes.values()) lane.shown?.node.destroy();
    this.lanes.clear();
  }

  destroy(): void {
    this.clear();
  }

  private advance(id: number, lane: Lane, nowMs: number): void {
    const shown = lane.shown;
    if (shown !== null && nowMs - shown.startedAt >= FX_TIMINGS.pointsMs) {
      shown.node.destroy();
      lane.shown = null;
    }
    if (
      lane.shown === null &&
      lane.queue.length > 0 &&
      nowMs - lane.lastStart >= FX_TIMINGS.pointsMs
    ) {
      const cmd = lane.queue.shift() as PointsCommand;
      const base = this.headOf(id);
      if (base !== null) {
        const node = this.createText(cmd.text.trim(), POINTS_COLORS[cmd.style]);
        node.label = `points:${id}`;
        this.overlay.addChild(node);
        lane.shown = { node, startedAt: nowMs, base };
      }
      lane.lastStart = nowMs;
    }
    const now = lane.shown;
    if (now !== null) {
      const pose = pointsPose(nowMs - now.startedAt);
      now.node.position.set(now.base.x, now.base.y + pose.dy);
      now.node.alpha = pose.alpha;
    }
  }

  private headOf(id: number): { x: number; y: number } | null {
    const view = this.actors.view(id);
    if (view !== undefined) {
      const pos = {
        x: view.root.x,
        y: labelBaseY(view.root.y, view.labelTop(), view.look.scaleY),
      };
      this.lastPos.set(id, pos);
      return pos;
    }
    return this.lastPos.get(id) ?? null;
  }
}
