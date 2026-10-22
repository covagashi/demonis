/**
 * Marcas de los luchadores (sprint 18, T4; `docs/fight-ui.md` §4): círculo de equipo bajo cada
 * luchador desde `GS` (`showTeamCircles`), marca de listo sobre la cabeza durante la colocación e
 * invisibles (`GA;150`) al 40 % si son el jugado o de su equipo y ocultos si no.
 *
 * - Círculo: `circle.swf` teñido con `TEAMS_COLOR` (VERIFICADO-CLIENTE `dofus/Constants.as:117-192`),
 *   aquí una elipse de 30 × 15 px de Flash con borde de 2 px del color del equipo y relleno al 25 %,
 *   en `object2` con el `zIndex` del actor menos 1 (debajo de él y encima del suelo de su celda).
 * - Listo: círculo verde (`--c-ok`) de 14 px con una marca blanca dibujada con trazos, en `overlay`.
 *
 * Las posiciones se copian de la vista del actor en cada `tick` (los luchadores se mueven y su vista
 * puede cambiar por otra al cambiar de apariencia o de criatura).
 */

import { type Container, Graphics } from "pixi.js";

import type { ActorView } from "../actors/ActorView";
import { labelBaseY } from "../actors/labels";
import type { WorldFightModel } from "../types";
import { teamColor } from "./constants";

/** Semiejes del círculo de equipo (px de Flash). */
export const TEAM_CIRCLE_RX = 15;
export const TEAM_CIRCLE_RY = 7.5;
export const TEAM_CIRCLE_STROKE = 2;
export const TEAM_CIRCLE_FILL_ALPHA = 0.25;
/** `--c-ok` de `packages/ui/src/tokens.css` (`world` no importa `ui`). */
export const READY_COLOR = 0x3e9b3a;
export const READY_DIAMETER = 14;
/** Alfa de un invisible que este cliente ve (el jugado o su equipo). */
export const HIDDEN_ALPHA = 0.4;

/** Lo que las marcas necesitan de la capa de actores. */
export interface FighterViews {
  view(id: number): ActorView | undefined;
}

function makeCircle(color: number): Graphics {
  const g = new Graphics({ label: "teamCircle" });
  g.ellipse(0, 0, TEAM_CIRCLE_RX, TEAM_CIRCLE_RY)
    .fill({ color, alpha: TEAM_CIRCLE_FILL_ALPHA })
    .stroke({ color, width: TEAM_CIRCLE_STROKE });
  g.eventMode = "none";
  return g;
}

function makeReady(): Graphics {
  const r = READY_DIAMETER / 2;
  const g = new Graphics({ label: "readyMark" });
  g.circle(0, -r, r).fill({ color: READY_COLOR });
  // Marca de verificación con trazos (sin fuentes).
  g.moveTo(-3.5, -r)
    .lineTo(-1, -r + 2.5)
    .lineTo(3.5, -r - 3)
    .stroke({ color: 0xffffff, width: 2, cap: "round", join: "round" });
  g.eventMode = "none";
  return g;
}

export class TeamMarks {
  private model: WorldFightModel | null = null;
  private readonly circles = new Map<number, Graphics>();
  private readonly readyMarks = new Map<number, Graphics>();
  /** Actores cuya visibilidad o alfa se tocó (para devolverlos al quitar la marca). */
  private readonly touched = new Set<number>();

  constructor(
    private readonly object2: Container,
    private readonly overlay: Container,
    private readonly actors: FighterViews,
  ) {}

  /** Círculos dibujados (tests y diagnóstico). */
  circleOf(id: number): Graphics | undefined {
    return this.circles.get(id);
  }

  readyOf(id: number): Graphics | undefined {
    return this.readyMarks.get(id);
  }

  setModel(model: WorldFightModel | null): void {
    this.model = model;
    const circles = new Map<number, number>();
    const ready = new Set<number>();
    if (model !== null) {
      if (model.showTeamCircles) {
        for (const [id, team] of model.teams) {
          if (!this.canSee(model, id)) continue;
          circles.set(id, teamColor(team, model.playedTeam));
        }
      }
      if (model.phase === "placement") {
        for (const id of model.ready) {
          if (model.teams.has(id)) ready.add(id);
        }
      }
    }
    for (const [id, g] of this.circles) {
      const color = circles.get(id);
      if (color !== undefined && g.label === `teamCircle:${color}`) continue;
      g.destroy();
      this.circles.delete(id);
    }
    for (const [id, color] of circles) {
      if (this.circles.has(id)) continue;
      const g = makeCircle(color);
      g.label = `teamCircle:${color}`;
      this.object2.addChild(g);
      this.circles.set(id, g);
    }
    for (const [id, g] of this.readyMarks) {
      if (ready.has(id)) continue;
      g.destroy();
      this.readyMarks.delete(id);
    }
    for (const id of ready) {
      if (this.readyMarks.has(id)) continue;
      const g = makeReady();
      this.overlay.addChild(g);
      this.readyMarks.set(id, g);
    }
    this.tick();
  }

  /** Copia posición y profundidad de cada vista y aplica la visibilidad de los invisibles. */
  tick(): void {
    const model = this.model;
    for (const [id, g] of this.circles) {
      const view = this.actors.view(id);
      g.visible = view !== undefined;
      if (view === undefined) continue;
      g.position.set(view.root.x, view.root.y);
      g.zIndex = view.root.zIndex - 1;
      g.alpha = model?.hidden.has(id) === true ? HIDDEN_ALPHA : 1;
    }
    for (const [id, g] of this.readyMarks) {
      const view = this.actors.view(id);
      g.visible = view !== undefined;
      if (view === undefined) continue;
      g.position.set(
        view.root.x,
        labelBaseY(view.root.y, view.labelTop(), view.look.scaleY),
      );
    }
    const hidden = model?.hidden ?? new Set<number>();
    for (const id of this.touched) {
      if (hidden.has(id)) continue;
      const view = this.actors.view(id);
      if (view !== undefined) {
        view.root.alpha = 1;
        view.root.visible = true;
      }
      this.touched.delete(id);
    }
    if (model === null) return;
    for (const id of hidden) {
      const view = this.actors.view(id);
      if (view === undefined) continue;
      this.touched.add(id);
      if (this.canSee(model, id)) {
        view.root.visible = true;
        view.root.alpha = HIDDEN_ALPHA;
      } else {
        view.root.visible = false;
      }
    }
  }

  destroy(): void {
    this.setModel(null);
  }

  /** Un invisible solo lo ve el jugado o su equipo. */
  private canSee(model: WorldFightModel, id: number): boolean {
    if (!model.hidden.has(id)) return true;
    if (id === model.playedId) return true;
    const team = model.teams.get(id);
    return team !== undefined && team === model.playedTeam;
  }
}
