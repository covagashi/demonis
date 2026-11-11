/**
 * Marcas por celda (sprint 47, H19 y H25): espadas de las peleas del mapa (`Gc+`, una por bando)
 * y objetos del suelo o del cercado (`GDO`), en la capa `overlay`. Las espadas son el clip del
 * Flash (`fightClipUrl`, sprint 50 T5) con el anillo del color de la pelea; sin la URL (tests y
 * arnés) se dibujan con `Graphics` con el color de su bando. Los objetos, con su icono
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

/**
 * Color del anillo de las espadas de la pelea `fightId`: `(cos(id) + 1) * 8388607`
 * (`dofus/aks/extend/GameIn.as`, `onChallenge`), truncado a 24 bits como `Color.setRGB`.
 */
export function fightRingColor(fightId: number): number {
  return Math.trunc((Math.cos(fightId) + 1) * 8388607) & 0xffffff;
}

/**
 * Origen y anillo de un clip de espadas: el origen es el `translate` del grupo raíz que escribe
 * `shapes-icons`; el anillo, el grupo al que apunta su primer `<use>` (el export `circle`), que
 * el Flash colorea con `color1`. Devuelve el SVG con ese grupo relleno de `color`.
 */
export function tintFightClip(
  svg: string,
  color: number | null,
): {
  svg: string;
  originX: number;
  originY: number;
  width: number;
  height: number;
} | null {
  const box = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  const origin =
    /<svg[^>]*><g transform="translate\(([-\d.]+)[ ,]([-\d.]+)\)">/.exec(svg);
  if (box === null || origin === null) return null;
  let out = svg;
  const first = /<g transform="translate[^"]*"><use xlink:href="#([^"]+)"/.exec(
    svg,
  );
  const alias =
    first === null
      ? null
      : new RegExp(`<use xlink:href="#([^"]+)" id="${first[1]}"`).exec(svg);
  const ring = alias?.[1] ?? first?.[1];
  if (ring !== undefined && color !== null) {
    const hex = `#${color.toString(16).padStart(6, "0")}`;
    out = out.replace(`<g id="${ring}"`, `<g id="${ring}" fill="${hex}"`);
  }
  return {
    svg: out,
    originX: Number(origin[1]),
    originY: Number(origin[2]),
    width: Number(box[1]),
    height: Number(box[2]),
  };
}

/** Texturas de clips teñidos por URL y color (se comparten entre mapas). */
const clipTextures = new Map<
  string,
  Promise<{ texture: Texture; anchorX: number; anchorY: number } | null>
>();

/**
 * Textura de un clip SVG de `shapes-icons` con su origen como ancla; `color` rellena el anillo
 * (`tintFightClip`), `null` lo deja como está (bandera de `Gf`). `null` si no carga.
 */
export function loadFightClip(
  url: string,
  color: number | null,
): Promise<{ texture: Texture; anchorX: number; anchorY: number } | null> {
  const key = `${url}#${color}`;
  let entry = clipTextures.get(key);
  if (entry === undefined) {
    entry = fetch(url)
      .then((r) =>
        r.ok ? r.text() : Promise.reject(new Error(String(r.status))),
      )
      .then(async (text) => {
        const tinted = tintFightClip(text, color);
        if (tinted === null) return null;
        const texture = await Assets.load<Texture>({
          src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(tinted.svg)}`,
          data: { resolution: 2 },
        });
        return {
          texture,
          anchorX: tinted.originX / tinted.width,
          anchorY: tinted.originY / tinted.height,
        };
      })
      .catch(() => null);
    clipTextures.set(key, entry);
  }
  return entry;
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
    private readonly fightClipUrl?: (clip: number | "flag") => string,
    /**
     * Sprint 53 (H25): aviso de que llegó un atlas de iconos. `itemIconUrl` devuelve `null` hasta
     * entonces (y pide el atlas), así que sin repintar el objeto se quedaría como saquito.
     */
    subscribeIcons?: (listener: () => void) => () => void,
  ) {
    this.root.eventMode = "none";
    parent.addChild(this.root);
    this.unsubscribeIcons = subscribeIcons?.(() => this.redraw());
  }

  private readonly unsubscribeIcons: (() => void) | undefined;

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
        const fallback = (): void => {
          const g = new Graphics();
          drawSwords(g, SWORD_COLORS[pin.side === 1 ? 1 : 0]);
          node.addChild(g);
        };
        if (this.fightClipUrl === undefined) fallback();
        else {
          void loadFightClip(
            this.fightClipUrl(pin.clip),
            fightRingColor(pin.fightId),
          ).then((clip) => {
            if (node.destroyed) return;
            if (clip === null) {
              fallback();
              return;
            }
            const sprite = new Sprite(clip.texture);
            sprite.anchor.set(clip.anchorX, clip.anchorY);
            node.addChild(sprite);
          });
        }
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
    this.unsubscribeIcons?.();
    this.root.destroy({ children: true });
  }
}
