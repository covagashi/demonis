/**
 * Nombre de un actor al pasar el ratón (sprint 13, T6; README §15.9). VERIFICADO-CLIENTE
 * `dofus/graphics/battlefield/DofusBattlefield.as:1953-2180`. El texto llega ya resuelto en
 * `ActorLabel` (`selectActorLabel`, `game-core`); aquí solo se dibuja.
 */

import { LABEL_TITLE_COLOR } from "@dc/game-core";
import { Container, Text, TextStyle } from "pixi.js";

import type { ActorLabel } from "../types";

/** Tamaño del texto y contorno (px de Flash). */
export const LABEL_FONT_SIZE = 12;
export const LABEL_STROKE = 2;
/** Separación entre la parte de arriba del actor y la base de la etiqueta. */
export const LABEL_GAP = 10;

const styles = new Map<number, TextStyle>();

function styleFor(color: number): TextStyle {
  let style = styles.get(color);
  if (style === undefined) {
    style = new TextStyle({
      fontFamily: "Verdana, Arial, sans-serif",
      fontSize: LABEL_FONT_SIZE,
      fill: color,
      stroke: { color: 0x000000, width: LABEL_STROKE, join: "round" },
      align: "center",
    });
    styles.set(color, style);
  }
  return style;
}

/** Líneas de la etiqueta de abajo arriba con su color: `lines` (orden dado) y encima el título. */
export function labelLines(
  label: ActorLabel,
): Array<{ text: string; color: number }> {
  const out: Array<{ text: string; color: number }> = [];
  const title =
    label.title === undefined
      ? undefined
      : label.stars !== undefined && label.stars > 0
        ? `${label.title} +${label.stars} %`
        : label.title;
  if (title !== undefined) out.push({ text: title, color: LABEL_TITLE_COLOR });
  for (const line of label.lines) out.push({ text: line, color: label.color });
  return out;
}

/**
 * Contenedor con una línea por texto, centrado en `x = 0` y con la base de la última línea en
 * `y = 0` (quien lo usa lo coloca sobre el actor). Crea `Text` de Pixi: solo con DOM.
 */
export function createLabel(label: ActorLabel): Container {
  const root = new Container({ label: "actorLabel" });
  const lines = labelLines(label);
  let y = 0;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (line === undefined) continue;
    const text = new Text({ text: line.text, style: styleFor(line.color) });
    text.anchor.set(0.5, 1);
    text.position.set(0, y);
    text.resolution = 2;
    y -= LABEL_FONT_SIZE + 2;
    root.addChild(text);
  }
  root.eventMode = "none";
  return root;
}

/** Base de la etiqueta: `yMin * scaleY / 100 - LABEL_GAP` sobre la posición del actor. */
export function labelBaseY(
  actorY: number,
  yMin: number | null,
  scaleY: number,
): number {
  return actorY + (yMin ?? -60) * (scaleY / 100) - LABEL_GAP;
}
