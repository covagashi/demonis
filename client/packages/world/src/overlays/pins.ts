/**
 * Marcas por celda (sprint 47, H19 y H25): espadas de las peleas del mapa (`Gc+`, una por bando)
 * y objetos del suelo o del cercado (`GDO`), en la capa `overlay`. Las espadas se dibujan con
 * `Graphics` (no hay sprite extraído del Flash) con el color de su bando; los objetos con su icono
 * (`itemIconUrl`) o, mientras no llega el atlas, un saquito. Se ocultan en pelea. Sin DOM.
 */

import type { WorldCellPin, WorldMapModel } from "@dc/game-core";
import { cellToScreen, spriteYOffset } from "@dc/game-core/rules";
import { Assets, Container, Graphics, Sprite, type Texture } from "pixi.js";

/** Lado dibujado del icono de un objeto del suelo (unidades del mundo). */
export const PIN_ITEM_SIZE = 24;
/** Colores de las espadas por bando (rojo y azul de los equipos del Flash). */
export const SWORD_COLORS: readonly [number, number] = [0xd04a3a, 0x3a72d0];

function cellPoint(
  map: WorldMapModel,
  cell: number,
): { x: number; y: number } | null {
  const data = map.cells[cell];
  if (data === undefined) return null;
  const p = cellToScreen(cell, map.width, data.groundLevel);
  return { x: p.x, y: p.y + spriteYOffset(data) };
}

function drawSwords(g: Graphics, color: number): void {
  for (const sign of [1, -1]) {
    g.moveTo(-10 * sign, -22).lineTo(10 * sign, -2);
    g.stroke({ width: 3, color: 0x2b1d10 });
    g.moveTo(-10 * sign, -22).lineTo(10 * sign, -2);
    g.stroke({ width: 1.5, color: 0xf2efe6 });
    g.moveTo(5 * sign, -10).lineTo(9 * sign, -14);
    g.stroke({ width: 3, color });
  }
  g.ellipse(0, 0, 10, 5).fill({ color, alpha: 0.35 });
}

function drawBag(g: Graphics): void {
  g.ellipse(0, -6, 7, 6)
    .fill({ color: 0x8a5a2b })
    .stroke({ width: 1, color: 0x2b1d10 });
  g.ellipse(0, 0, 8, 3).fill({ color: 0x000000, alpha: 0.2 });
}

export class CellPins {
  readonly root = new Container({ label: "pinOverlay" });
  private pins: readonly WorldCellPin[] = [];
  private hidden = false;
  private painted: {
    kind: WorldCellPin["kind"];
    cell: number;
    x: number;
    y: number;
  }[] = [];

  constructor(
    parent: Container,
    private readonly map: WorldMapModel,
    private readonly itemIconUrl?: (templateId: number) => string | null,
  ) {
    this.root.eventMode = "none";
    parent.addChild(this.root);
  }

  set(pins: readonly WorldCellPin[]): void {
    this.pins = pins;
    this.redraw();
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.root.visible = !hidden;
  }

  /** Lo pintado (tests y `debug.overlays`). */
  drawn(): readonly {
    kind: WorldCellPin["kind"];
    cell: number;
    x: number;
    y: number;
  }[] {
    return this.painted;
  }

  private redraw(): void {
    for (const child of this.root.removeChildren())
      child.destroy({ children: true });
    this.painted = [];
    if (this.hidden) return;
    for (const pin of this.pins) {
      const at = cellPoint(this.map, pin.cell);
      if (at === null) continue;
      const node = new Container({ label: `${pin.kind}:${pin.cell}` });
      node.position.set(at.x, at.y);
      this.painted.push({ kind: pin.kind, cell: pin.cell, x: at.x, y: at.y });
      if (pin.kind === "swords") {
        const g = new Graphics();
        drawSwords(g, SWORD_COLORS[pin.side === 1 ? 1 : 0]);
        node.addChild(g);
      } else {
        const url = this.itemIconUrl?.(pin.templateId) ?? null;
        if (url === null) {
          const g = new Graphics();
          drawBag(g);
          node.addChild(g);
        } else {
          void Assets.load<Texture>(url).then(
            (texture) => {
              if (node.destroyed) return;
              const sprite = new Sprite(texture);
              sprite.anchor.set(0.5, 1);
              sprite.width = PIN_ITEM_SIZE;
              sprite.height = PIN_ITEM_SIZE;
              node.addChild(sprite);
            },
            () => {
              if (node.destroyed) return;
              const g = new Graphics();
              drawBag(g);
              node.addChild(g);
            },
          );
        }
      }
      this.root.addChild(node);
    }
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}
