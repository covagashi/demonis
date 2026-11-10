/**
 * Burbujas y clips extra de la pelea (sprint 18, T4; `docs/fight-ui.md` §5): no bloquean el
 * secuenciador y se pintan `durationMs` en paralelo, en la capa `overlay`.
 *
 * - `bubble`: texto (por ejemplo «¡Fallo crítico!») en un recuadro blanco sobre la cabeza.
 * - `extraClip`: `critical` (aviso de golpe crítico, `CRITICAL_HIT_DURATION`) es una estrella
 *   amarilla sobre la cabeza; `turn` (`highlight.swf`, inicio de turno) un anillo blanco bajo el
 *   luchador. Son sustitutos dibujados de los clips del Flash hasta tener sus assets.
 * - `cellMark` (sprint 50, H43): la bandera de `clips/flag.swf` (`flagUrl`) y un anillo rojo en
 *   la celda; sin la URL o mientras carga, una flecha roja dibujada en lugar de la bandera.
 */

import { Container, Graphics, Sprite, Text, TextStyle } from "pixi.js";

import { labelBaseY } from "../actors/labels";
import { loadFightClip } from "../overlays/pins";
import type { FxCommand } from "../types";
import type { FighterViews } from "./TeamMarks";

export type BubbleCommand = Extract<FxCommand, { kind: "bubble" }>;
export type ExtraClipCommand = Extract<FxCommand, { kind: "extraClip" }>;
export type CellMarkCommand = Extract<FxCommand, { kind: "cellMark" }>;

const BUBBLE_FONT_SIZE = 12;
const BUBBLE_PAD = 4;
/** Fundido de salida de burbujas y clips. */
const FADE_MS = 250;

interface Item {
  node: Container;
  actorId: number;
  startedAt: number;
  durationMs: number;
  /** `head` sobre la cabeza; `feet` en la celda del actor; `cell` en `cell`. */
  anchor: "head" | "feet" | "cell";
  cell?: number;
}

export interface BubblesOptions {
  /** Para los tests sin DOM: sustituye la creación del `Text` de Pixi. */
  createText?: (text: string) => Container;
  /** Posición de una celda en el mundo (para `cellMark`). */
  cellPos?: (cell: number) => { x: number; y: number } | null;
  /** SVG de la bandera (`icons/fights/flag.svg`). */
  flagUrl?: string;
}

let bubbleStyle: TextStyle | null = null;

function defaultText(text: string): Container {
  bubbleStyle ??= new TextStyle({
    fontFamily: 'Verdana, Tahoma, "DejaVu Sans", sans-serif',
    fontSize: BUBBLE_FONT_SIZE,
    fill: 0x000000,
    align: "center",
  });
  const t = new Text({ text, style: bubbleStyle });
  t.resolution = 2;
  return t;
}

export class Bubbles {
  private readonly items: Item[] = [];
  private readonly createText: (text: string) => Container;
  private readonly cellPos: BubblesOptions["cellPos"];
  private readonly flagUrl: string | undefined;

  constructor(
    private readonly overlay: Container,
    private readonly actors: FighterViews,
    options: BubblesOptions = {},
  ) {
    this.createText = options.createText ?? defaultText;
    this.cellPos = options.cellPos;
    this.flagUrl = options.flagUrl;
  }

  get count(): number {
    return this.items.length;
  }

  bubble(cmd: BubbleCommand, nowMs: number): void {
    const root = new Container({ label: `bubble:${cmd.actorId}` });
    const text = this.createText(cmd.text);
    const w = Math.max(text.width, 10) + BUBBLE_PAD * 2;
    const h = Math.max(text.height, BUBBLE_FONT_SIZE) + BUBBLE_PAD * 2;
    const box = new Graphics();
    box
      .roundRect(-w / 2, -h, w, h, 4)
      .fill({ color: 0xffffff })
      .stroke({ color: 0x000000, width: 1 });
    text.position.set(-w / 2 + BUBBLE_PAD, -h + BUBBLE_PAD);
    root.addChild(box, text);
    this.push(root, cmd.actorId, nowMs, cmd.durationMs, "head");
  }

  extraClip(cmd: ExtraClipCommand, nowMs: number): void {
    const g = new Graphics({ label: `extraClip:${cmd.clip}:${cmd.actorId}` });
    if (cmd.clip === "critical") {
      const pts: number[] = [];
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 9 : 4;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        pts.push(Math.cos(a) * r, Math.sin(a) * r - 12);
      }
      g.poly(pts)
        .fill({ color: 0xffd200 })
        .stroke({ color: 0x8a5a00, width: 1 });
      this.push(g, cmd.actorId, nowMs, cmd.durationMs, "head");
    } else {
      g.ellipse(0, 0, 20, 10).stroke({ color: 0xffffff, width: 2, alpha: 0.9 });
      this.push(g, cmd.actorId, nowMs, cmd.durationMs, "feet");
    }
  }

  cellMark(cmd: CellMarkCommand, nowMs: number): void {
    const root = new Container({ label: `cellMark:${cmd.cell}` });
    // El anillo se queda siempre: el primer fotograma de `flag.swf` deja la flecha muy alta y su
    // rombo del suelo es casi transparente.
    const ring = new Graphics();
    ring.ellipse(0, 0, 16, 8).stroke({ color: 0xe02020, width: 2 });
    const arrow = new Graphics();
    arrow
      .poly([-6, -34, 6, -34, 6, -24, 11, -24, 0, -12, -11, -24, -6, -24])
      .fill({ color: 0xe02020 })
      .stroke({ color: 0x5a0000, width: 1 });
    root.addChild(ring, arrow);
    if (this.flagUrl !== undefined) {
      void loadFightClip(this.flagUrl, null).then((clip) => {
        if (root.destroyed || clip === null) return;
        const sprite = new Sprite(clip.texture);
        sprite.anchor.set(clip.anchorX, clip.anchorY);
        arrow.destroy();
        root.addChild(sprite);
      });
    }
    root.eventMode = "none";
    const it: Item = {
      node: root,
      actorId: cmd.actorId,
      startedAt: nowMs,
      durationMs: cmd.durationMs,
      anchor: "cell",
      cell: cmd.cell,
    };
    this.overlay.addChild(root);
    this.items.push(it);
    this.place(it);
  }

  tick(nowMs: number): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i] as Item;
      const elapsed = nowMs - it.startedAt;
      if (elapsed >= it.durationMs) {
        it.node.destroy({ children: true });
        this.items.splice(i, 1);
        continue;
      }
      const left = it.durationMs - elapsed;
      it.node.alpha = left < FADE_MS ? left / FADE_MS : 1;
      this.place(it);
    }
  }

  clear(): void {
    for (const it of this.items) it.node.destroy({ children: true });
    this.items.length = 0;
  }

  destroy(): void {
    this.clear();
  }

  private push(
    node: Container,
    actorId: number,
    nowMs: number,
    durationMs: number,
    anchor: Item["anchor"],
  ): void {
    node.eventMode = "none";
    const it: Item = { node, actorId, startedAt: nowMs, durationMs, anchor };
    this.overlay.addChild(node);
    this.items.push(it);
    this.place(it);
  }

  private place(it: Item): void {
    if (it.anchor === "cell") {
      const p =
        it.cell === undefined ? null : (this.cellPos?.(it.cell) ?? null);
      if (p !== null) it.node.position.set(p.x, p.y);
      return;
    }
    const view = this.actors.view(it.actorId);
    if (view === undefined) return;
    const y =
      it.anchor === "feet"
        ? view.root.y
        : labelBaseY(view.root.y, view.labelTop(), view.look.scaleY);
    it.node.position.set(view.root.x, y);
  }
}
