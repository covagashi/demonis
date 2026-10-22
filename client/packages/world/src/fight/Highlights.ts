/**
 * Marcas de celdas de la pelea (sprint 18, T4; `docs/fight-ui.md` §3). Cada `key` tiene un
 * `Graphics` en su capa (`zone`, `select` o `pointer`) con los rombos `CELL_COORD[slope]` de sus
 * celdas rellenos de su color y alfa. Una celda con objeto de capa 2 y `movement > 1` se pinta en
 * `object2` con `zIndex = celda*100 + 2` para que el objeto no la tape (VERIFICADO-CLIENTE
 * `ank/battlefield/SelectionHandler.as:60-100`). Las celdas inactivas no se pintan.
 *
 * Sin parpadeo: una `key` que ya existe vacía y vuelve a dibujar el mismo `Graphics` (y reutiliza
 * los de `object2` por celda); nunca se destruye y se crea otro en el mismo tick.
 */

import type { WorldMapModel } from "@dc/game-core";
import { cellPolygon } from "@dc/game-core/rules";
import { type Container, Graphics } from "pixi.js";

import { Z_PER_CELL } from "../layers";
import type { CellHighlight, HighlightLayer } from "../types";

/** Hueco de `object2` de una selección tapada por un objeto: `celda*100 + 2`. */
export const Z_SELECTION_OBJECT2 = 2;

export type HighlightContainers = Readonly<
  Record<HighlightLayer | "object2", Container>
>;

/** Lo pintado de una `key` (tests y `__dcTest`). */
export interface DrawnHighlight {
  key: string;
  layer: HighlightLayer;
  color: number;
  alpha: number;
  /** Celdas pintadas en su capa. */
  cells: readonly number[];
  /** Celdas pintadas en `object2` (con objeto de capa 2 y `movement > 1`). */
  object2Cells: readonly number[];
}

interface Entry {
  graphics: Graphics;
  layer: HighlightLayer;
  /** `Graphics` de `object2` por celda (se reutilizan entre llamadas). */
  covered: Map<number, Graphics>;
  drawn: DrawnHighlight;
}

/** ¿Va la selección en `object2`? Objeto de capa 2 y `movement > 1` (`SelectionHandler.as:66-84`). */
export function selectionInObject2(
  cell: { layerObject2Num: number; movement: number } | undefined,
): boolean {
  return cell !== undefined && cell.layerObject2Num > 0 && cell.movement > 1;
}

function diamond(map: WorldMapModel, cell: number): number[] {
  const [l, t, r, b] = cellPolygon(map, cell);
  return [l.x, l.y, t.x, t.y, r.x, r.y, b.x, b.y];
}

export class Highlights {
  private readonly entries = new Map<string, Entry>();

  constructor(
    private readonly layers: HighlightContainers,
    private readonly map: WorldMapModel,
  ) {}

  /** Sustituye la marca de cada `key` de `list`; `cells: []` la borra. Las demás siguen igual. */
  set(list: readonly CellHighlight[]): void {
    for (const h of list) {
      if (h.cells.length === 0) this.drop(h.key);
      else this.draw(h);
    }
  }

  /** Lo pintado ahora, en orden de alta de las `key`. */
  drawn(): DrawnHighlight[] {
    return [...this.entries.values()].map((e) => e.drawn);
  }

  /** `Graphics` de una `key` en su capa (tests: identidad entre llamadas). */
  graphicsOf(key: string): Graphics | undefined {
    return this.entries.get(key)?.graphics;
  }

  clear(): void {
    for (const key of [...this.entries.keys()]) this.drop(key);
  }

  destroy(): void {
    this.clear();
  }

  private draw(h: CellHighlight): void {
    let entry = this.entries.get(h.key);
    if (entry !== undefined && entry.layer !== h.layer) {
      this.drop(h.key);
      entry = undefined;
    }
    if (entry === undefined) {
      const graphics = new Graphics({ label: `highlight:${h.key}` });
      graphics.eventMode = "none";
      this.layers[h.layer].addChild(graphics);
      entry = {
        graphics,
        layer: h.layer,
        covered: new Map(),
        drawn: {
          key: h.key,
          layer: h.layer,
          color: h.color,
          alpha: h.alpha,
          cells: [],
          object2Cells: [],
        },
      };
      this.entries.set(h.key, entry);
    }
    const g = entry.graphics;
    g.clear();
    const cells: number[] = [];
    const object2Cells: number[] = [];
    const seen = new Set<number>();
    for (const id of h.cells) {
      if (seen.has(id)) continue;
      seen.add(id);
      const cell = this.map.cells[id];
      if (cell === undefined || cell.active === 0) continue;
      if (selectionInObject2(cell)) {
        object2Cells.push(id);
        continue;
      }
      g.poly(diamond(this.map, id)).fill({ color: h.color, alpha: h.alpha });
      cells.push(id);
    }
    // `object2`: un `Graphics` por celda con su `zIndex`; los que sobran se quitan.
    const keep = new Set(object2Cells);
    for (const [id, cg] of entry.covered) {
      if (keep.has(id)) continue;
      cg.destroy();
      entry.covered.delete(id);
    }
    for (const id of object2Cells) {
      let cg = entry.covered.get(id);
      if (cg === undefined) {
        cg = new Graphics({ label: `highlight:${h.key}:${id}` });
        cg.eventMode = "none";
        cg.zIndex = id * Z_PER_CELL + Z_SELECTION_OBJECT2;
        this.layers.object2.addChild(cg);
        entry.covered.set(id, cg);
      }
      cg.clear();
      cg.poly(diamond(this.map, id)).fill({ color: h.color, alpha: h.alpha });
    }
    entry.drawn = {
      key: h.key,
      layer: h.layer,
      color: h.color,
      alpha: h.alpha,
      cells,
      object2Cells,
    };
  }

  private drop(key: string): void {
    const entry = this.entries.get(key);
    if (entry === undefined) return;
    this.entries.delete(key);
    entry.graphics.destroy();
    for (const cg of entry.covered.values()) cg.destroy();
  }
}
