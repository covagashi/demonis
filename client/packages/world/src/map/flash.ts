/**
 * Destello de celdas (sprint 14, T5): en la capa `select`, el rombo de cada celda relleno blanco
 * al 50 % con borde blanco de 2 px que se desvanece en 1500 ms. Lo usa la tecla `A`
 * (`SHOWTRIGGERS`, celdas de salida). Sin DOM: solo Pixi sobre el contenedor de la capa.
 */

import type { PickMap } from "@dc/game-core/rules";
import { cellPolygon } from "@dc/game-core/rules";
import { Container, Graphics } from "pixi.js";

export const FLASH_FADE_MS = 1500;
export const FLASH_FILL_ALPHA = 0.5;
export const FLASH_STROKE_PX = 2;

/** Alfa del destello a `elapsedMs` de haberse lanzado (1 al empezar, 0 a los 1500 ms). */
export function flashAlpha(elapsedMs: number): number {
  if (elapsedMs <= 0) return 1;
  if (elapsedMs >= FLASH_FADE_MS) return 0;
  return 1 - elapsedMs / FLASH_FADE_MS;
}

interface Flash {
  node: Container;
  startedAt: number;
}

export class CellFlashes {
  private readonly flashes: Flash[] = [];

  constructor(
    private readonly layer: Container,
    private readonly map: PickMap,
  ) {}

  /** Destellos vivos (tests). */
  get count(): number {
    return this.flashes.length;
  }

  add(cells: readonly number[], nowMs: number): void {
    if (cells.length === 0) return;
    const node = new Container({ label: "cellFlash" });
    for (const cell of cells) {
      if (this.map.cells[cell] === undefined) continue;
      const [l, t, r, b] = cellPolygon(this.map, cell);
      const g = new Graphics({ label: `flash:${cell}` });
      g.poly([l.x, l.y, t.x, t.y, r.x, r.y, b.x, b.y])
        .fill({ color: 0xffffff, alpha: FLASH_FILL_ALPHA })
        .stroke({ color: 0xffffff, width: FLASH_STROKE_PX });
      node.addChild(g);
    }
    this.layer.addChild(node);
    this.flashes.push({ node, startedAt: nowMs });
  }

  tick(nowMs: number): void {
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i] as Flash;
      const a = flashAlpha(nowMs - f.startedAt);
      if (a <= 0) {
        f.node.destroy({ children: true });
        this.flashes.splice(i, 1);
      } else {
        f.node.alpha = a;
      }
    }
  }

  destroy(): void {
    for (const f of this.flashes) f.node.destroy({ children: true });
    this.flashes.length = 0;
  }
}
